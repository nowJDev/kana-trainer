# 로컬 ONNX 문장 임베딩으로 허용 의도를 분류하고 실패 시 규칙 사용을 유지한다.
from __future__ import annotations

import os
import re
from pathlib import Path


def default_model_dir():
    return Path(os.environ.get('KANA_TRAINER_MODEL_DIR', Path.home() / '.kana-trainer' / 'models' / 'multilingual-e5-small'))


class LocalSentenceEncoder:
    def __init__(self, model_dir=None):
        self.model_dir = Path(model_dir) if model_dir is not None else default_model_dir()
        self._session = self._tokenizer = None

    def encode(self, texts):
        import numpy as np
        if self._session is None:
            import onnxruntime as ort
            from tokenizers import Tokenizer
            tokenizer = Tokenizer.from_file(str(self.model_dir / 'tokenizer.json'))
            tokenizer.enable_truncation(max_length=128)
            tokenizer.enable_padding(pad_id=1, pad_token='<pad>')
            options = ort.SessionOptions()
            options.intra_op_num_threads = 2
            session = ort.InferenceSession(str(self.model_dir / 'onnx' / 'model_quantized.onnx'), sess_options=options, providers=['CPUExecutionProvider'])
            self._tokenizer, self._session = tokenizer, session
        encodings = self._tokenizer.encode_batch(['query: ' + text for text in texts])
        inputs = {'input_ids': np.asarray([entry.ids for entry in encodings], dtype=np.int64),
                  'attention_mask': np.asarray([entry.attention_mask for entry in encodings], dtype=np.int64),
                  'token_type_ids': np.asarray([entry.type_ids for entry in encodings], dtype=np.int64)}
        hidden = self._session.run(None, inputs)[0]
        mask = inputs['attention_mask'][..., None]
        pooled = (hidden * mask).sum(axis=1) / mask.sum(axis=1).clip(min=1)
        return pooled / np.linalg.norm(pooled, axis=1, keepdims=True).clip(min=1e-12)


class SemanticIntentClassifier:
    def __init__(self, config, *, model_dir=None):
        self.config = config
        self.encoder = LocalSentenceEncoder(model_dir)
        self.error = None
        self._vectors = None
        self._labels = []
        self._examples = []
        self.last_scores = {}
        for intent, examples in config['examples'].items():
            self._labels.extend([intent] * len(examples))
            self._examples.extend(examples)
        self._labels.extend(['UNKNOWN'] * len(config['negative_examples']))
        self._examples.extend(config['negative_examples'])

    def classify(self, text):
        if self.error is not None:
            return None, None
        try:
            if self._vectors is None:
                self._vectors = self.encoder.encode([self._normalize(value) for value in self._examples])
            vector = self.encoder.encode([self._normalize(text)])[0]
            scores = self._vectors @ vector
            # 같은 의도의 예문 둘 대신 서로 다른 의도의 최대 점수를 비교한다.
            by_intent = {}
            for intent, score in zip(self._labels, scores):
                by_intent[intent] = max(by_intent.get(intent, -1.0), float(score))
            self.last_scores = by_intent
            ranked = sorted(by_intent.items(), key=lambda item: item[1], reverse=True)
            (intent, score), (_, runner_up) = ranked[:2]
            if intent == 'UNKNOWN' or score < self.config['threshold'] or score - runner_up < self.config['margin']:
                return None, score
            return intent, score
        except Exception as error:
            # 선택적 라이브러리·모델 파일·추론 장애는 온라인 요청 없이 규칙으로 돌아간다.
            self.error = f'{type(error).__name__}: {error}'
            return None, None

    @staticmethod
    def _normalize(text):
        # 의도 선택에서는 문자 정체성의 영향을 제거하고 실제 대상은 규칙 결과만 쓴다.
        return re.sub(r'[\u3040-\u30ff\u3400-\u9fff○]+', '항목', text)
