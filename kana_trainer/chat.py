# 등록된 SQLite 학습 자료와 사용자 기록에서만 자연어 응답을 구성한다.
from __future__ import annotations

import sqlite3
from dataclasses import dataclass, field

from .domain import StudySessionRecord, unlocked_kana_level_from_records
from .nlp import QuestionParser

HELP_EXAMPLES = ('し는 어떻게 읽어?', 'がっこう 뜻 알려줘', '조사 は 설명해줘', '조사 に 예문',
                 'シ와ツ 차이', '이번 주 가타카나 오답 5개', '오늘 정답률', '히라가나 레벨 어디까지 열렸어?')


@dataclass(frozen=True)
class ChatResponse:
    code: str
    answer: str
    intent: str | None = None
    data: dict = field(default_factory=dict)
    sources: tuple[dict, ...] = ()
    suggestions: tuple[str, ...] = ()
    match_score: float | None = None
    match_source: str = 'rule'


class LearningChatService:
    def __init__(self, database, parser=None):
        self.database = database
        self.parser = parser if parser is not None else QuestionParser()

    def ask(self, message, context_item_id=None):
        question = self.parser.parse(message)
        def respond(code, answer, data=None, sources=(), suggestions=()):
            return ChatResponse(code, answer, question.intent, data or {}, tuple(sources), tuple(suggestions),
                                question.match_score, question.match_source)
        if question.code != 'OK':
            # 단독 항목도 DB에서 확인한 후보만 표시한다.
            if question.code == 'AMBIGUOUS' and question.targets:
                try:
                    candidates = self._candidates(question, question.targets[0])
                except (sqlite3.Error, OSError, ValueError):
                    return respond('DATABASE_ERROR', '학습 DB를 읽을 수 없습니다. DB 경로와 파일 상태를 확인해 주세요.')
                return respond('AMBIGUOUS', question.error, {'candidates': candidates}, self._sources(candidates), HELP_EXAMPLES[:4])
            return respond(question.code, question.error, suggestions=HELP_EXAMPLES)
        if question.intent in ('WRONG_ANSWERS', 'STUDY_STATS', 'UNLOCK_STATUS', 'HELP') and question.targets:
            if len(question.targets) > 1:
                return respond('AMBIGUOUS', '여러 항목이 지정되어 있습니다. 항목명을 빼고 한 가지 조회 조건으로 다시 질문해 주세요.')
            return respond('INVALID_CONDITION', '이 질문은 개별 항목을 지정해 조회할 수 없습니다. 항목명을 빼고 다시 질문해 주세요.')
        if question.count_specified and question.intent not in ('WRONG_ANSWERS', 'EXAMPLES'):
            return respond('INVALID_CONDITION', '조회 개수는 오답과 예문에만 지정할 수 있습니다. 개수 조건을 빼 주세요.')
        if question.intent == 'HELP':
            return respond('OK', '등록된 자료와 내 기록을 한 번에 한 가지씩 물어보세요.\n' + '\n'.join(HELP_EXAMPLES), suggestions=HELP_EXAMPLES)
        try:
            if question.intent == 'WRONG_ANSWERS':
                kind = question.kind or question.question_kind
                if question.level is not None:
                    return respond('INVALID_CONDITION', '오답 기록에는 레벨이 없어 레벨별로 조회할 수 없습니다.')
                rows = self.database.wrong_answers(script=question.script, kind=kind, start=question.start, end=question.end,
                                                   limit=None if question.kind and question.question_kind else question.limit)
                if question.question_kind:
                    rows = [row for row in rows if row['question_kind'] == question.question_kind][:question.limit]
                note = ('날짜 없는 기존 누적 오답은 이 기간 조회에서 제외했습니다.' if question.start or question.end
                        else '날짜 없는 기존 누적 오답도 포함합니다.')
                lines = [f"{row['symbol']}: 정답 {row['expected']}, {row['count']}회, 마지막 답 {row['last_answer']}." for row in rows]
                sources = ({'label': '내 학습 기록', 'source': 'SQLite:answer_attempts'},) + (({'label': '기존 오답 기록', 'source': 'SQLite:legacy_wrong_answers'},) if any(row['legacy_count'] for row in rows) else ())
                return respond('OK' if rows else 'NO_DATA', ('\n'.join(lines) if rows else '조회 조건에 해당하는 오답이 없습니다.') + '\n' + note,
                               {'rows': rows}, sources if rows else ())
            if question.intent == 'STUDY_STATS':
                sessions = self.database.sessions(script=question.script, start=question.start, end=question.end)
                attempts = self.database.attempts(script=question.script, start=question.start, end=question.end)
                if question.level is not None:
                    if question.script is None:
                        return respond('AMBIGUOUS', '레벨별 통계는 히라가나 또는 가타카나를 지정해 주세요.')
                    marker = f':{question.script}:level{question.level}'
                    sessions = [row for row in sessions if marker == ':' + ':'.join(row['mode'].split(':')[1:])]
                    attempts = [row for row in attempts if marker == ':' + ':'.join(row['mode'].split(':')[1:])]
                typed_only = question.kind is not None or question.question_kind is not None
                note = ''
                if typed_only:
                    if question.kind:
                        item_ids = {row['item_id'] for row in self.database.items(kind=question.kind)}
                        attempts = [row for row in attempts if row['item_id'] in item_ids]
                    if question.question_kind:
                        attempts = [row for row in attempts if row['question_kind'] == question.question_kind]
                    sessions = []
                    note = '종류별 통계는 개별 제출 답안만 집계합니다. 기존 세션에는 종류별 예정 문항 수가 없어 세션 정답률에서 제외했습니다.'
                if not sessions and not attempts:
                    return respond('NO_DATA', '조회 조건에 해당하는 학습 기록이 없습니다.' + ('\n' + note if note else ''))
                correct, questions = sum(row['correct'] for row in sessions), sum(row['questions'] for row in sessions)
                submitted_correct, submitted = sum(row['is_correct'] for row in attempts), len(attempts)
                session_accuracy = round(correct / questions * 100, 1) if questions else None
                attempt_accuracy = round(submitted_correct / submitted * 100, 1) if submitted else None
                lines = [note] if typed_only else [f'학습 세션 {len(sessions)}회.']
                if not typed_only:
                    lines.append(f'세션 정답률 {correct}/{questions} ({session_accuracy:.1f}%).' if session_accuracy is not None else '세션 정답률을 계산할 문항이 없습니다.')
                lines.append(f'제출 답안 정답률 {submitted_correct}/{submitted} ({attempt_accuracy:.1f}%).' if attempt_accuracy is not None else '기존 세션에는 개별 제출 답안 기록이 없습니다.')
                return respond('OK', '\n'.join(lines), dict(sessions=sessions, attempts=attempts, session_accuracy=session_accuracy, attempt_accuracy=attempt_accuracy),
                               (({'label': '내 학습 기록', 'source': 'SQLite:study_sessions'},) if sessions else ()) + ({'label': '내 제출 답안', 'source': 'SQLite:answer_attempts'},))
            if question.intent == 'UNLOCK_STATUS':
                if question.script is None:
                    return respond('AMBIGUOUS', '히라가나 또는 가타카나를 지정해 주세요.')
                if question.start or question.end or question.kind or question.question_kind or question.level is not None:
                    return respond('INVALID_CONDITION', '현재 해금 상태는 문자 체계별 전체 학습 기록을 기준으로 조회합니다. 기간, 종류, 레벨 조건을 빼 주세요.')
                rows = self.database.sessions(script=question.script)
                records = tuple(StudySessionRecord(**row) for row in rows)
                level = unlocked_kana_level_from_records(records, question.script)
                label = '히라가나' if question.script == 'hiragana' else '가타카나'
                return respond('OK', f'{label}는 레벨 {level}까지 열렸습니다. 다음 단계 해금 기준은 해당 레벨 읽기 세션 정답률 80%입니다.',
                               {'unlocked_level': level}, ({'label': '내 학습 기록', 'source': 'SQLite:study_sessions'},))
            if question.start or question.end:
                return respond('INVALID_CONDITION', '자료 조회에는 기간을 사용할 수 없습니다. 기간 조건을 빼 주세요.')
            targets = question.targets
            if not targets and question.uses_context and context_item_id:
                candidates = [row for row in self.database.items(kind=question.kind, script=question.script) if row['item_id'] == context_item_id and (question.level is None or row['level'] == question.level)]
                if not candidates:
                    return respond('NOT_FOUND', '현재 항목이 조회 조건에 맞는 등록 자료가 아닙니다.')
                targets = (candidates[0]['text'],)
            else:
                candidates = []
            required = 2 if question.intent == 'COMPARISON' else 1
            if len(targets) != required:
                return respond('AMBIGUOUS', '비교할 두 항목을 정확히 지정해 주세요.' if required == 2 else '조회할 문자나 단어를 정확히 지정해 주세요.', suggestions=HELP_EXAMPLES[:5])
            selected = []
            for target in targets:
                rows = candidates or self._candidates(question, target)
                if not rows:
                    return respond('NOT_FOUND', f'{target}은(는) 조회 조건에 맞는 등록 자료가 없습니다.')
                if len(rows) > 1:
                    options = tuple(f"{('조사 ' if row['kind'] == 'particle' else '문자 ' if row['kind'] == 'kana' else '단어 ' if row['kind'] == 'word' else '문형 ')}{row['text']} {self._intent_label(question.intent)}" for row in rows)
                    return respond('AMBIGUOUS', '여러 등록 항목이 있습니다. 문자와 종류를 골라 다시 질문해 주세요.\n' + '\n'.join(f"{self._kind_label(row)} {row['text']} ({row['romaji']})" for row in rows),
                                   {'candidates': rows}, self._sources(rows), options)
                selected.append(rows[0])
            sources = self._sources(selected)
            if question.intent == 'COMPARISON':
                left, right = selected
                relation = next((row for row in self.database.relations() if {row['left_text'], row['right_text']} == {left['text'], right['text']}), None)
                if relation:
                    return respond('OK', relation['note'] + '.', {'items': selected, 'relation': relation}, sources + ({'label': '내장 비교 자료', 'source': relation['source'], 'left_item_id': left['item_id'], 'right_item_id': right['item_id']},))
                if left['romaji'] and left['romaji'] == right['romaji']:
                    return respond('OK', f"{left['text']}와 {right['text']}의 등록 로마자 읽기는 모두 {left['romaji']}입니다. 별도 비교 설명은 등록되어 있지 않습니다.", {'items': selected}, sources)
                return respond('NO_DATA', '두 항목의 비교 설명이 등록되어 있지 않습니다.', {'items': selected}, sources)
            item = selected[0]
            key = {'READING': 'romaji', 'MEANING': 'meaning', 'EXPLANATION': 'note', 'EXAMPLES': 'examples'}[question.intent]
            value = item[key]
            if key == 'examples':
                value = value[:question.limit]
            if not value:
                return respond('NO_DATA', f"{item['text']}의 {self._intent_label(question.intent)} 자료가 등록되어 있지 않습니다.", {'item': item}, sources)
            if key == 'romaji' and item['reading'] and item['reading'] != value:
                value += f" ({item['reading']})"
            return respond('OK', f"{item['text']}: " + ('\n'.join(value) if isinstance(value, list) else value) + '.', ({'item': item, 'examples': value} if key == 'examples' else {'item': item}), sources)
        except (sqlite3.Error, OSError, ValueError):
            return respond('DATABASE_ERROR', '학습 DB를 읽을 수 없습니다. DB 경로와 파일 상태를 확인해 주세요.')

    def _candidates(self, question, target):
        rows = self.database.items(kind=question.kind, script=question.script, text=target)
        return [row for row in rows if question.level is None or row['level'] == question.level]

    @staticmethod
    def _sources(items):
        return tuple({'label': '내장 학습자료', 'source': row['source'], 'item_id': row['item_id']} for row in items)

    @staticmethod
    def _kind_label(item):
        return {'kana': '문자', 'word': '단어', 'particle': '조사', 'pattern': '문형'}[item['kind']]

    @staticmethod
    def _intent_label(intent):
        return {'READING': '읽기', 'MEANING': '뜻', 'EXPLANATION': '설명', 'EXAMPLES': '예문', 'COMPARISON': '비교'}[intent]
