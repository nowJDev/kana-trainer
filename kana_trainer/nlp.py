# 규칙으로 질문 조건을 추출하고 선택적 로컬 모델로 허용 의도를 보완한다.
from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta

from .resources import resource_path

INTENTS = ('READING', 'MEANING', 'EXPLANATION', 'EXAMPLES', 'COMPARISON',
           'WRONG_ANSWERS', 'STUDY_STATS', 'UNLOCK_STATUS', 'HELP')
RULES = {
    'READING': r'읽|발음|독음|로마자',
    'MEANING': r'뜻|의미|번역',
    'EXPLANATION': r'설명|(?<!사)용법|쓰임|문법',
    'EXAMPLES': r'예문|예시|용례',
    'COMPARISON': r'차이|비교|구별|구분',
    'WRONG_ANSWERS': r'오답|틀린|틀렸|틀리|실수한',
    'STUDY_STATS': r'정답률|통계|학습\s*기록|학습량|성적|몇\s*문제',
    'UNLOCK_STATUS': r'해금|열렸|열려|열린|잠금|레벨.*(?:가능|어디|단계)|단계.*(?:열|가능)',
    'HELP': r'도움말|도와줘|사용법|무엇을.*물|질문.*(?:가능|할\s*수)',
}
JAPANESE = r'[\u3040-\u30ff\u3400-\u9fff○]+'


@dataclass(frozen=True)
class ParsedQuestion:
    code: str = 'OK'
    intent: str | None = None
    targets: tuple[str, ...] = ()
    script: str | None = None
    kind: str | None = None
    question_kind: str | None = None
    start: str | None = None
    end: str | None = None
    limit: int | None = 10
    count_specified: bool = False
    level: int | None = None
    uses_context: bool = False
    match_score: float | None = None
    match_source: str = 'rule'
    error: str = ''


class QuestionParser:
    def __init__(self, *, semantic=True, model_dir=None, today=date.today):
        self.today = today
        self.semantic_enabled = semantic
        self.model_dir = model_dir
        self._classifier = None
        self.semantic_error = None

    def parse(self, message):
        if not isinstance(message, str) or not message.strip() or len(message) > 2000:
            return ParsedQuestion(code='UNKNOWN', error='짧은 학습 질문을 입력해 주세요.')
        text = unicodedata.normalize('NFKC', message).strip()
        targets = tuple(dict.fromkeys(re.findall(JAPANESE, text)))
        # 등록된 복합 조사와 문형은 따옴표로 명시한 전체 문자열을 보존한다.
        quoted = re.findall(r'["\'「](.*?)["\'」]', text)
        if quoted:
            targets = tuple(value.strip() for value in quoted)
        elif re.search(r'(?:から\s*/\s*まで|ね\s*/\s*よ)', text):
            targets = (re.search(r'(?:から\s*/\s*まで|ね\s*/\s*よ)', text).group().replace('/', ' / ').replace('  ', ' '),)
        if not targets:
            latin = re.findall(r'(?<![A-Za-z])[A-Za-z]+(?:\s*/\s*[A-Za-z]+)?(?![A-Za-z])', text)
            targets = tuple(word.lower() for word in latin if word.lower() not in ('hiragana', 'katakana', 'db', 'sql'))
        uses_context = bool(re.search(r'이거|이것|현재\s*(?:문자|단어|문제)', text))
        script_values = [script for label, script in (('히라가나', 'hiragana'), ('가타카나', 'katakana')) if label in text or script in text.lower()]
        if len(script_values) > 1:
            return ParsedQuestion(code='AMBIGUOUS', error='히라가나와 가타카나 중 하나를 지정해 주세요.')
        script = script_values[0] if script_values else None
        kinds = [value for label, value in [('조사', 'particle'), ('단어', 'word'), ('문형', 'pattern'), ('문자', 'kana')] if label in text]
        if len(kinds) > 1:
            return ParsedQuestion(code='AMBIGUOUS', error='문자, 단어, 조사, 문형 중 한 가지 종류를 지정해 주세요.')
        kind = kinds[0] if kinds else None
        # 변경 명령과 외부 정보 요청은 유사도가 높아도 학습 조회로 처리하지 않는다.
        if re.search(r'삭제|지워|수정|저장해|실행해|다운로드|설치해|만들어|지어|그려|작문|생성|주식|환율|날씨|기온|맛집|뉴스|여행\s*추천|코드\s*작성|SQL', text, re.I):
            return ParsedQuestion(code='UNKNOWN', error='등록된 학습 자료와 내 학습 기록만 조회할 수 있습니다.')
        intents = [intent for intent, pattern in RULES.items() if re.search(pattern, text)]
        question_kind = None
        if any(value in intents for value in ('WRONG_ANSWERS', 'STUDY_STATS')) and len(intents) == 2:
            qualifier = next((value for value in ('READING', 'MEANING') if value in intents), None)
            if qualifier and re.search(r'(?:읽기|뜻|의미|로마자)\s*(?:오답|정답률|통계)', text):
                question_kind = 'reading' if qualifier == 'READING' else 'meaning'
                intents.remove(qualifier)
        # 소리/우리말 등 변형 표현이 함께 있으면 모델 호출 전에 복수 의도를 거절한다.
        meaning_cue = re.search(r'뜻|의미|한국말|우리말|한국어', text)
        reading_cue = re.search(r'읽|발음|소리|음가', text)
        examples_cue = re.search(r'문장|예문|예시', text)
        explicit_multiple = re.search(r'둘\s*다|두\s*가지|모두', text)
        if (explicit_multiple and sum(bool(cue) for cue in (meaning_cue, reading_cue, examples_cue)) >= 2) or (meaning_cue and reading_cue and re.search(r'함께|하고|와|과', text)) or len(intents) > 1:
            return ParsedQuestion(code='MULTI_INTENT', error='읽기, 뜻, 예문, 오답 등 한 가지씩 질문해 주세요.')
        values = dict(targets=targets, script=script, kind=kind, question_kind=question_kind, uses_context=uses_context)
        try:
            values.update(self._conditions(text))
        except ValueError as error:
            return ParsedQuestion(code='INVALID_CONDITION', error=str(error), **values)
        source, score = 'rule', None
        intent = intents[0] if intents else None
        if intent is None and re.fullmatch(r'[\s\w\u3040-\u30ff?？]+', text) and (text.rstrip('?？').strip() == ''.join(targets) or text in ('이거', '이것')):
            return ParsedQuestion(code='AMBIGUOUS', error='이 항목의 읽기, 뜻, 설명, 예문 중 무엇을 조회할까요?', **values)
        if intent is None and self.semantic_enabled and (targets or uses_context or re.search(r'학습|공부|문제|성공|단계', text)):
            try:
                if self._classifier is None:
                    from .semantic import SemanticIntentClassifier
                    config = json.loads(resource_path('config/nlp.ko.json').read_text(encoding='utf-8'))
                    self._classifier = SemanticIntentClassifier(config, model_dir=self.model_dir)
                intent, score = self._classifier.classify(text)
                self.semantic_error = self._classifier.error
            except (OSError, ValueError, KeyError, TypeError) as error:
                self.semantic_error = f'{type(error).__name__}: {error}'
            source = 'semantic' if intent else 'fallback'
        if intent not in INTENTS:
            return ParsedQuestion(code='UNKNOWN', match_score=score, match_source=source,
                                  error='질문을 이해하지 못했습니다. 도움말의 질문 예시를 사용해 주세요.', **values)
        return ParsedQuestion(intent=intent, match_score=score, match_source=source, **values)

    def _conditions(self, text):
        start = end = None
        today = self.today()
        if re.search(r'어제|내일|지난\s*달|지난\s*월|올해|작년|최근|이번\s*년', text):
            raise ValueError('지원 기간은 오늘, 이번 주, 지난 주, 이번 달 또는 명시한 날짜 범위입니다.')
        dates = re.findall(r'\d{4}-\d{1,2}-\d{1,2}', text)
        periods = [name for name, pattern in [('today', r'오늘'), ('thisweek', r'이번\s*주'), ('lastweek', r'지난\s*주'), ('month', r'이번\s*달|이번\s*월')] if re.search(pattern, text)]
        if dates:
            if len(dates) != 2 or not re.search(r'\d{4}-\d{1,2}-\d{1,2}\s*부터.*\d{4}-\d{1,2}-\d{1,2}\s*까지', text) or periods:
                raise ValueError('날짜는 YYYY-MM-DD부터 YYYY-MM-DD까지 형식으로 지정해 주세요.')
            try:
                first, last = (date.fromisoformat(value) for value in dates)
                if first > last:
                    raise ValueError('시작 날짜는 종료 날짜보다 늦을 수 없습니다.')
                start, end = first, last + timedelta(days=1)
            except (ValueError, OverflowError) as error:
                raise ValueError('유효한 날짜와 날짜 순서를 확인해 주세요.') from error
        elif len(periods) > 1:
            raise ValueError('조회 기간은 하나만 지정해 주세요.')
        elif periods:
            period = periods[0]
            if period == 'today':
                start, end = today, today + timedelta(days=1)
            elif period in ('thisweek', 'lastweek'):
                start = today - timedelta(days=today.weekday() + (7 if period == 'lastweek' else 0))
                end = start + timedelta(days=7)
            else:
                start = today.replace(day=1)
                end = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
        counts = re.findall(r'(-?\d+(?:\.\d+)?)\s*(?:개|건)', text)
        limit = None if re.search(r'전부|모든|전체\s*오답', text) else 10
        if counts:
            if len(counts) != 1 or not counts[0].isdigit() or not 1 <= int(counts[0]) <= 100:
                raise ValueError('조회 개수는 1부터 100까지의 정수로 지정해 주세요.')
            limit = int(counts[0])
        levels = re.findall(r'(?:레벨\s*(-?\d+(?:\.\d+)?)|(-?\d+(?:\.\d+)?)\s*(?:레벨|단계))', text)
        level = None
        if levels:
            numbers = [a or b for a, b in levels]
            if len(numbers) != 1 or not numbers[0].isdigit() or not 1 <= int(numbers[0]) <= 4:
                raise ValueError('레벨은 1부터 4까지 지정해 주세요.')
            level = int(numbers[0])
        return dict(start=start.isoformat() if start else None, end=end.isoformat() if end else None, limit=limit, count_specified=bool(counts) or limit is None, level=level)
