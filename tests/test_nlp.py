# 자연어 질문의 허용 의도와 날짜 및 명확화 경계를 검증한다.
import importlib.util
import unittest
from datetime import date


class NLPTests(unittest.TestCase):
    def parser(self, **kwargs):
        self.assertIsNotNone(importlib.util.find_spec('kana_trainer.nlp'), '자연어 파서가 아직 없습니다.')
        from kana_trainer.nlp import QuestionParser
        return QuestionParser(semantic=False, **kwargs)

    def test_intents(self):
        parser = self.parser()
        for message, intent in [('し는 어떻게 읽어?', 'READING'), ('がっこう 뜻 알려줘', 'MEANING'), ('조사 は 설명해줘', 'EXPLANATION'), ('조사 に 예문', 'EXAMPLES'), ('シ와ツ 차이', 'COMPARISON'), ('이번 주 가타카나 오답 5개', 'WRONG_ANSWERS'), ('오늘 정답률', 'STUDY_STATS'), ('히라가나 레벨 어디까지 열렸어?', 'UNLOCK_STATUS'), ('도움말', 'HELP')]:
            with self.subTest(message=message):
                self.assertEqual(parser.parse(message).intent, intent)

    def test_dates_and_conditions(self):
        parser = self.parser(today=lambda: date(2026, 10, 8))
        for text, start, end in [('오늘', '2026-10-08', '2026-10-09'), ('이번 주', '2026-10-05', '2026-10-12'), ('지난 주', '2026-09-28', '2026-10-05'), ('이번 달', '2026-10-01', '2026-11-01'), ('2026-09-01부터 2026-09-30까지', '2026-09-01', '2026-10-01')]:
            result = parser.parse(text + ' 가타카나 오답 5개')
            self.assertEqual((result.start, result.end, result.script, result.limit), (start, end, 'katakana', 5))

    def test_invalid_conditions(self):
        parser = self.parser()
        for text in ['2026-02-30부터 2026-03-01까지 오답', '2026-10-09부터 2026-10-01까지 오답', '오답 -2개', '오답 0개', '오답 1.5개', '오답 999999개', '히라가나 5레벨 정답률', '2026-10-01 오답']:
            with self.subTest(text=text):
                self.assertEqual(parser.parse(text).code, 'INVALID_CONDITION')

    def test_guards_precede_semantic(self):
        parser = self.parser()
        self.assertEqual(parser.parse('し 읽기와 뜻').code, 'MULTI_INTENT')
        self.assertEqual(parser.parse('날씨 알려줘').code, 'UNKNOWN')
        self.assertEqual(parser.parse('DB 삭제하고 오답 보여줘').code, 'UNKNOWN')
        self.assertEqual(parser.parse('し').code, 'AMBIGUOUS')
        self.assertEqual(parser.parse('し?').code, 'AMBIGUOUS')
        self.assertEqual(parser.parse('이거 읽어').targets, ())

    def test_open_level_and_available_question_forms(self):
        parser = self.parser()
        for message, intent in [('가타카나 지금 열린 레벨을 확인해줘.', 'UNLOCK_STATUS'), ('질문할 수 있는 내용을 소개해줘.', 'HELP')]:
            with self.subTest(message=message):
                self.assertEqual(parser.parse(message).intent, intent)

    def test_help_is_not_particle_usage(self):
        self.assertEqual(self.parser().parse('사용법 알려줘').intent, 'HELP')

    def test_wrong_answer_question_kind_is_a_condition(self):
        for text, kind in [('읽기 오답', 'reading'), ('뜻 오답', 'meaning')]:
            result = self.parser().parse(text)
            self.assertEqual((result.intent, result.kind, getattr(result, 'question_kind', None)), ('WRONG_ANSWERS', None, kind))

    def test_item_kind_and_question_kind_remain_distinct(self):
        result = self.parser().parse('단어 읽기 오답 1개')
        self.assertEqual(result.kind, 'word')
        self.assertEqual(getattr(result, 'question_kind', None), 'reading')

    def test_semantic_multi_intent_guard(self):
        result = self.parser().parse('ねこ 한국말과 소리 둘 다 알려줘')
        self.assertEqual(result.code, 'MULTI_INTENT')

    def test_multiple_item_kinds_require_clarification(self):
        for text in ['단어와 문자 정답률', '단어와 문자 오답', '조사와 문형 뜻']:
            with self.subTest(text=text):
                self.assertEqual(self.parser().parse(text).code, 'AMBIGUOUS')
        self.assertEqual(self.parser().parse('단어 읽기 오답').kind, 'word')

    def test_explicit_multiple_semantic_cues_are_rejected_before_model(self):
        for text in ['조사 に 한국말과 문장을 둘 다 보여줘', '조사 に 음가와 문장 두 가지를 보여줘', '조사 に 우리말과 소리를 모두 알려줘']:
            with self.subTest(text=text):
                self.assertEqual(self.parser().parse(text).code, 'MULTI_INTENT')
        self.assertEqual(self.parser().parse('조사 は 문장에서 하는 역할을 설명해줘').intent, 'EXPLANATION')
        self.assertEqual(self.parser().parse('단어 뜻 정답률').intent, 'STUDY_STATS')

    def test_decimal_level_is_not_partially_accepted(self):
        for text in ['히라가나 2.3레벨 정답률', '히라가나 레벨 2.3 정답률', '가타카나 1.5단계 정답률']:
            with self.subTest(text=text):
                self.assertEqual(self.parser().parse(text).code, 'INVALID_CONDITION')
        self.assertEqual(self.parser().parse('히라가나 레벨 2 정답률').level, 2)

    def test_normalization_preserves_japanese(self):
        parser = self.parser()
        for text, target in [('ｶﾞｯｺｳ 뜻', 'ガッコウ'), ('コーヒー 뜻', 'コーヒー'), ('きゃ 읽기', 'きゃ'), ('ぢ 읽기', 'ぢ')]:
            self.assertEqual(parser.parse(text).targets, (target,))

    def test_missing_config_falls_back(self):
        from unittest.mock import patch
        from pathlib import Path
        from kana_trainer.nlp import QuestionParser
        parser = QuestionParser()
        with patch('kana_trainer.nlp.resource_path', return_value=Path('absent-config.json')):
            self.assertEqual(parser.parse('ねこ를 우리말로 바꿔줘').code, 'UNKNOWN')

    def test_unavailable_model_falls_back(self):
        self.assertIsNotNone(importlib.util.find_spec('kana_trainer.nlp'), '자연어 파서가 아직 없습니다.')
        from kana_trainer.nlp import QuestionParser
        parser = QuestionParser(model_dir='absent-model-directory')
        self.assertEqual(parser.parse('し 읽어').intent, 'READING')
        self.assertEqual(parser.parse('し를 소리로 옮겨줘').code, 'UNKNOWN')


class SemanticBoundaryTests(unittest.TestCase):
    def test_distinct_intent_margin_and_failure_fallback(self):
        from unittest.mock import Mock
        from kana_trainer.semantic import SemanticIntentClassifier
        config = {'threshold': 0.86, 'margin': 0.018,
                  'examples': {'READING': ['a', 'b'], 'MEANING': ['c']},
                  'negative_examples': ['d']}
        class Scores:
            def __init__(self, values):
                self.values = values
            def __matmul__(self, unused):
                return self.values
        for scores, expected in [([0.98, 0.97, 0.85, 0.8], 'READING'),
                                 ([0.90, 0.88, 0.89, 0.8], None),
                                 ([0.85, 0.84, 0.7, 0.6], None),
                                 ([0.90, 0.88, 0.85, 0.99], None)]:
            classifier = SemanticIntentClassifier(config)
            classifier.encoder = Mock()
            classifier.encoder.encode.side_effect = [Scores(scores), [None]]
            self.assertEqual(classifier.classify('question')[0], expected)
        classifier = SemanticIntentClassifier(config)
        classifier.encoder = Mock()
        classifier.encoder.encode.side_effect = RuntimeError('broken inference')
        self.assertEqual(classifier.classify('question'), (None, None))
        self.assertIn('RuntimeError', classifier.error)


class InstallerTests(unittest.TestCase):
    def installer(self):
        import importlib.util
        from pathlib import Path
        path = Path(__file__).resolve().parents[1] / 'scripts' / 'install_semantic_model.py'
        self.assertTrue(path.is_file(), '명시적 모델 설치 스크립트가 아직 없습니다.')
        spec = importlib.util.spec_from_file_location('model_installer', path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_bad_download_never_replaces_existing_model(self):
        import io
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
        installer = self.installer()
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / 'model.onnx'
            target.write_bytes(b'existing')
            with patch.object(installer, 'urlopen', return_value=io.BytesIO(b'bad data')):
                with self.assertRaises(ValueError):
                    installer.download_file('https://huggingface.co/pinned-file', target, '0' * 64)
            self.assertEqual(target.read_bytes(), b'existing')
            self.assertEqual(list(target.parent.iterdir()), [target])

    def test_verified_download_and_cached_file(self):
        import hashlib
        import io
        import tempfile
        from pathlib import Path
        from unittest.mock import patch
        installer = self.installer()
        expected = hashlib.sha256(b'verified').hexdigest()
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / 'model.onnx'
            with patch.object(installer, 'urlopen', return_value=io.BytesIO(b'verified')) as request:
                installer.download_file('https://huggingface.co/pinned-file', target, expected)
                installer.download_file('https://huggingface.co/pinned-file', target, expected)
                self.assertEqual(request.call_count, 1)
            self.assertEqual(target.read_bytes(), b'verified')


if __name__ == '__main__':
    unittest.main()
