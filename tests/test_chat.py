# 임시 SQLite 데이터로 읽기 전용 학습 질문 응답을 검증한다.
import importlib.util
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

from kana_trainer.database import LearningDatabase, SQLiteStudyHistoryStore
from kana_trainer.nlp import ParsedQuestion


class ChatTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'learning.db'
        self.database = LearningDatabase(self.path)

    def service(self):
        self.assertIsNotNone(importlib.util.find_spec('kana_trainer.chat'), '학습 채팅 서비스가 아직 없습니다.')
        from kana_trainer.chat import LearningChatService
        from kana_trainer.nlp import QuestionParser
        return LearningChatService(self.database, QuestionParser(semantic=False, today=lambda: date(2026, 10, 8)))

    def test_grounded_content(self):
        service = self.service()
        for message, expected in [('し는 어떻게 읽어?', 'shi'), ('がっこう 뜻 알려줘', '학교'), ('조사 は 설명해줘', '주제를 표시'), ('조사 に 예문', '学校に行きます'), ('シ와ツ 차이', '왼쪽 열림')]:
            with self.subTest(message=message):
                response = service.ask(message)
                self.assertEqual(response.code, 'OK')
                self.assertIn(expected, response.answer)
                self.assertTrue(response.sources)

    def test_sources_have_user_labels_and_grounded_ids(self):
        result = self.service().ask('し 읽어')
        self.assertEqual(result.sources[0]['label'], '내장 학습자료')
        self.assertEqual(result.sources[0]['item_id'], 'kana:hiragana:し')

    def test_particle_kind_and_ambiguity_are_explicit(self):
        self.assertIn('은/는', self.service().ask('조사 は 뜻').answer)
        result = self.service().ask('は 설명')
        self.assertEqual(result.code, 'AMBIGUOUS')
        self.assertEqual({row['kind'] for row in result.data['candidates']}, {'kana', 'particle'})
        self.assertNotIn('kana:hiragana', result.answer)

    def test_unknown_period_is_not_all_time(self):
        self.assertEqual(self.service().ask('어제 정답률').code, 'INVALID_CONDITION')

    def test_duplicate_romaji_clarifies(self):
        response = self.service().ask('ji 읽어')
        self.assertEqual(response.code, 'AMBIGUOUS')
        self.assertTrue({'じ', 'ぢ', 'ジ', 'ヂ'}.issubset({row['text'] for row in response.data['candidates']}))

    def test_scope_and_missing_content(self):
        service = self.service()
        for message, code in [('し', 'AMBIGUOUS'), ('읽어줘', 'AMBIGUOUS'), ('unknown 뜻', 'NOT_FOUND'), ('こんにちは 뜻', 'NOT_FOUND'), ('날씨 알려줘', 'UNKNOWN'), ('し 읽기와 뜻', 'MULTI_INTENT'), ('し 설명', 'NO_DATA'), ('がっこう 예문', 'NO_DATA'), ('ア와イ 차이', 'NO_DATA')]:
            with self.subTest(message=message):
                self.assertEqual(service.ask(message).code, code)

    def test_context_is_explicit_and_does_not_persist(self):
        service = self.service()
        self.assertEqual(service.ask('이거 읽어').code, 'AMBIGUOUS')
        self.assertIn('shi', service.ask('이거 읽어', context_item_id='kana:hiragana:し').answer)
        service.ask('し 읽어')
        self.assertEqual(service.ask('이거 읽어').code, 'AMBIGUOUS')

    def test_context_obeys_kind_script_and_level(self):
        service = self.service()
        for message in ['가타카나 이거 읽어', '이거 단어 읽어', '이거 4레벨 읽어']:
            with self.subTest(message=message):
                self.assertEqual(service.ask(message, context_item_id='kana:hiragana:し').code, 'NOT_FOUND')
        self.assertEqual(service.ask('히라가나 문자 이거 1레벨 읽어', context_item_id='kana:hiragana:し').code, 'OK')

    def test_wrong_answers_intersect_item_kind_and_question_kind_before_limit(self):
        for unused in range(3):
            self.database.record_attempt('し', 'shi', '?', is_correct=False)
        self.database.record_attempt('ねこ', 'neko', '?', is_correct=False)
        for unused in range(2):
            self.database.record_attempt('ねこ', '고양이', '?', is_correct=False, question_kind='meaning')
        result = self.service().ask('단어 읽기 오답 1개')
        self.assertEqual(result.code, 'OK')
        self.assertEqual([(row['symbol'], row['question_kind'], row['count']) for row in result.data['rows']], [('ねこ', 'reading', 1)])

    def test_registered_examples_allow_count_without_generation(self):
        service = self.service()
        item = self.database.items(kind='particle', text='に')[0]
        result = service.ask('조사 に 예문 1개')
        self.assertEqual(result.code, 'OK')
        self.assertIn(item['examples'][0], result.answer)
        self.assertNotIn(item['examples'][1], result.answer)
        self.assertEqual(result.data['examples'], item['examples'][:1])
        all_result = service.ask('조사 に 예문 전부')
        self.assertEqual(all_result.data['examples'], item['examples'])
        self.assertEqual(service.ask('오늘 조사 に 예문 1개').code, 'INVALID_CONDITION')
        self.assertEqual(service.ask('がっこう 뜻 1개').code, 'INVALID_CONDITION')

    def test_non_example_content_rejects_explicit_default_count(self):
        self.assertEqual(self.service().ask('がっこう 뜻 10개').code, 'INVALID_CONDITION')

    def test_kind_filtered_stats_use_typed_attempts_without_session_denominator(self):
        store = SQLiteStudyHistoryStore(self.database)
        store.record_session('섞인 학습', 'romaji:hiragana:level1', correct=8, total=10, created_at='2026-10-08T10:00:00')
        self.database.record_attempt('し', 'shi', 'shi', is_correct=True, created_at='2026-10-08T10:00:00')
        self.database.record_attempt('ねこ', 'neko', '?', is_correct=False, created_at='2026-10-08T10:00:00')
        self.database.record_attempt('ねこ', '고양이', '고양이', is_correct=True, question_kind='meaning', created_at='2026-10-08T10:00:00')
        self.database.record_attempt('미등록', 'a', 'a', is_correct=True, mode='romaji:hiragana:level1', created_at='2026-10-08T10:00:00')
        result = self.service().ask('오늘 단어 정답률')
        self.assertEqual(result.code, 'OK')
        self.assertEqual(result.data['session_accuracy'], None)
        self.assertEqual(result.data['attempt_accuracy'], 50.0)
        self.assertEqual(len(result.data['attempts']), 2)
        self.assertIn('종류별', result.answer)
        self.assertIn('제외', result.answer)
        self.assertEqual(self.service().ask('오늘 정답률').data['session_accuracy'], 80.0)

    def test_kind_filtered_stats_explain_missing_legacy_attempts(self):
        SQLiteStudyHistoryStore(self.database).record_session('과거 단어', 'romaji:hiragana:level4', correct=9, total=10, created_at='2026-10-08T10:00:00')
        result = self.service().ask('오늘 단어 정답률')
        self.assertEqual(result.code, 'NO_DATA')
        self.assertIn('종류별', result.answer)
        self.assertIn('개별', result.answer)

    def test_stats_separate_sessions_and_attempts(self):
        store = SQLiteStudyHistoryStore(self.database)
        store.record_session('히라가나', 'romaji:hiragana:level1', correct=8, total=10, created_at='2026-10-08T10:00:00')
        self.database.record_attempt('し', 'shi', 'shi', is_correct=True, created_at='2026-10-08T10:00:00')
        self.database.record_attempt('し', 'shi', 'si?', is_correct=False, created_at='2026-10-08T11:00:00')
        result = self.service().ask('오늘 정답률')
        self.assertEqual(result.code, 'OK')
        self.assertEqual((result.data['session_accuracy'], result.data['attempt_accuracy']), (80.0, 50.0))
        self.assertIn('50.0%', result.answer)

    def test_wrong_answers_and_legacy_note(self):
        legacy = Path(self.temp.name) / 'wrong.json'
        legacy.write_text(json.dumps({'シ': {'romaji': 'shi', 'count': 3, 'last_answer': 'tsu'}}), encoding='utf-8')
        self.database = LearningDatabase(self.path, legacy_wrong_path=legacy)
        self.database.record_attempt('ツ', 'tsu', 'shi', is_correct=False, created_at='2026-10-06T11:00:00')
        service = self.service()
        all_result = service.ask('가타카나 오답')
        self.assertEqual(sum(row['count'] for row in all_result.data['rows']), 4)
        self.assertIn('날짜 없는', all_result.answer)
        period = service.ask('이번 주 가타카나 오답 5개')
        self.assertEqual([row['symbol'] for row in period.data['rows']], ['ツ'])
        self.assertIn('제외', period.answer)

    def test_explicit_count_is_only_supported_for_wrong_answers_and_examples(self):
        store = SQLiteStudyHistoryStore(self.database)
        for index in range(2):
            store.record_session('학습', 'romaji:hiragana:level1', correct=1, total=2,
                                 created_at=f'2026-10-08T10:0{index}:00')
        service = self.service()
        for message in ['오늘 학습 기록 1개', '오늘 정답률 10개', '히라가나 해금 1개', '도움말 1개']:
            with self.subTest(message=message):
                response = service.ask(message)
                self.assertEqual(response.code, 'INVALID_CONDITION')
                self.assertIn('개수', response.answer)
                self.assertFalse(response.data)
        self.assertEqual(len(service.ask('오늘 학습 기록').data['sessions']), 2)
        self.assertEqual(service.ask('도움말').code, 'OK')

    def test_unlock_rejects_unsupported_filter_conditions(self):
        service = self.service()
        for message in ['오늘 히라가나 해금', '히라가나 레벨 2 해금'] + [f'히라가나 {kind} 해금' for kind in ('문자', '단어', '조사', '문형')]:
            with self.subTest(message=message):
                self.assertEqual(service.ask(message).code, 'INVALID_CONDITION')
        for question_kind in ('reading', 'meaning', 'particle'):
            question = ParsedQuestion(intent='UNLOCK_STATUS', script='hiragana', question_kind=question_kind)
            with self.subTest(question_kind=question_kind), patch.object(service.parser, 'parse', return_value=question):
                self.assertEqual(service.ask('해금').code, 'INVALID_CONDITION')
        self.assertEqual(service.ask('해금').code, 'AMBIGUOUS')
        self.assertEqual(service.ask('히라가나 해금').code, 'OK')

    def test_unlock_uses_existing_threshold(self):
        SQLiteStudyHistoryStore(self.database).record_session('히라가나', 'romaji:hiragana:level1', correct=8, total=10)
        response = self.service().ask('히라가나 레벨 어디까지 열렸어?')
        self.assertEqual(response.data['unlocked_level'], 2)
        self.assertIn('80%', response.answer)

    def test_generated_or_mixed_requests_are_not_partially_answered(self):
        service = self.service()
        for message in ['조사 に 예문을 새로 만들어줘', 'ねこ 뜻 알려주고 그림도 그려줘', 'し 읽어주고 시를 지어줘', '조사 は 설명하고 작문해줘']:
            with self.subTest(message=message):
                self.assertIn(service.ask(message).code, ('UNKNOWN', 'MULTI_INTENT'))

    def test_aggregate_queries_reject_individual_targets(self):
        self.database.record_attempt('し', 'shi', '?', is_correct=False)
        self.database.record_attempt('ねこ', '고양이', '?', is_correct=False, question_kind='meaning')
        service = self.service()
        for message in ['し 오답 보여줘', 'ねこ 정답률', 'し 히라가나 열린 레벨', 'ねこ 도움말']:
            with self.subTest(message=message):
                response = service.ask(message)
                self.assertEqual(response.code, 'INVALID_CONDITION')
                self.assertIn('항목', response.answer)
                self.assertFalse(response.data)
        self.assertEqual(service.ask('오답').code, 'OK')
        self.assertEqual(service.ask('정답률').code, 'OK')

    def test_aggregate_queries_clarify_multiple_targets(self):
        service = self.service()
        for message in ['し와 ねこ 오답', 'し와 ねこ 정답률', 'し와 ねこ 히라가나 열린 레벨', 'し와 ねこ 도움말']:
            with self.subTest(message=message):
                self.assertEqual(service.ask(message).code, 'AMBIGUOUS')

    def test_corrupted_attempt_date_returns_database_error(self):
        self.database.record_attempt('し', 'shi', '?', is_correct=False)
        with self.database.connection() as connection:
            connection.execute("UPDATE answer_attempts SET created_at='bad-date'")
        service = self.service()
        for message in ['정답률', '오늘 정답률', '오답', '오늘 오답']:
            with self.subTest(message=message):
                self.assertEqual(service.ask(message).code, 'DATABASE_ERROR')

    def test_corrupted_stored_date_returns_database_error(self):
        with self.database.connection() as connection:
            connection.execute("INSERT INTO study_sessions(title,mode,script,correct,questions,created_at) VALUES('broken','romaji:hiragana:level1','hiragana',1,1,'broken')")
        self.assertEqual(self.service().ask('정답률').code, 'DATABASE_ERROR')

    def test_corrupted_stored_json_returns_database_error(self):
        with self.database.connection() as connection:
            connection.execute("UPDATE learning_items SET examples='broken' WHERE item_id='kana:hiragana:し'")
        self.assertEqual(self.service().ask('し 읽어').code, 'DATABASE_ERROR')
        self.assertEqual(self.service().ask('し').code, 'DATABASE_ERROR')

    def test_no_data_and_database_error(self):
        service = self.service()
        self.assertEqual(service.ask('오늘 정답률').code, 'NO_DATA')
        self.assertEqual(service.ask('오답').code, 'NO_DATA')
        self.path.unlink()
        self.assertEqual(service.ask('し 읽어').code, 'DATABASE_ERROR')

    def test_question_never_changes_database(self):
        service = self.service()
        before = self.path.read_bytes()
        service.ask('し 읽어')
        service.ask('오답')
        service.ask('오늘 정답률')
        self.assertEqual(self.path.read_bytes(), before)


if __name__ == '__main__':
    unittest.main()
