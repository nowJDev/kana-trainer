# 별도 홀드아웃으로 규칙과 실제 로컬 모델의 의도 정확도 및 거절을 평가한다.
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from kana_trainer.nlp import QuestionParser
from kana_trainer.resources import resource_path


def evaluate(parser, cases):
    supported = correct = rejected = unsupported = semantic_uses = 0
    failures = []
    details = []
    for case in cases:
        response = parser.parse(case['message'])
        actual = response.intent if response.code == 'OK' else response.code
        expected = case.get('intent', case.get('code'))
        if 'intent' in case:
            supported += 1
            correct += actual == expected
        if expected == 'UNKNOWN':
            unsupported += 1
            rejected += actual == 'UNKNOWN'
        semantic_uses += response.match_source == 'semantic'
        detail = dict(message=case['message'], expected=expected, actual=actual,
                      match_source=response.match_source, match_score=response.match_score)
        if actual != expected:
            failures.append(detail)
        details.append(detail)
    return dict(supported=supported, supported_correct=correct,
                intent_accuracy=round(correct / supported * 100, 1) if supported else 0,
                unsupported=unsupported, false_accepts=unsupported - rejected,
                semantic_usage=semantic_uses, failures=failures,
                model_error=parser.semantic_error, details=details)


def main(argv=None):
    argument_parser = argparse.ArgumentParser(description='독립 자연어 질문 홀드아웃 평가.')
    argument_parser.add_argument('--model-dir', type=Path)
    argument_parser.add_argument('--fixture', type=Path, default=resource_path('tests/fixtures/nlp-evaluation.json'))
    args = argument_parser.parse_args(argv)
    cases = json.loads(args.fixture.read_text(encoding='utf-8-sig'))
    result = evaluate(QuestionParser(model_dir=args.model_dir), cases)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    unsafe = any(failure['expected'] in ('UNKNOWN', 'AMBIGUOUS', 'MULTI_INTENT') or failure['actual'] != 'UNKNOWN' for failure in result['failures'])
    return 0 if result['intent_accuracy'] >= 90 and result['false_accepts'] == 0 and result['semantic_usage'] > 0 and not unsafe and not result['model_error'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
