# SQLite 학습 콘텐츠와 기록 및 JSON 이관의 계약을 검증한다.
import importlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from datetime import datetime, timedelta, timezone

from kana_trainer.content import StaticKanaContentRepository


class LearningDatabaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        try:
            self.module = importlib.import_module('kana_trainer.database')
        except ModuleNotFoundError:
            self.fail('SQLite 학습 DB 구현이 필요합니다.')

    def database(self, **kwargs):
        return self.module.LearningDatabase(self.root / 'learning.sqlite3', **kwargs)

    def write_json(self, name, value):
        path = self.root / name
        path.write_text(json.dumps(value, ensure_ascii=False), encoding='utf-8')
        return path

    def test_content_repository_matches_every_static_method(self):
        db = self.database()
        actual = self.module.SQLiteKanaContentRepository(db)
        expected = StaticKanaContentRepository()
        for script in ('hiragana', 'katakana', ' HIRAGANA '):
            for level in (None, 1, 2, 3):
                self.assertEqual(actual.kana_entries(script, level=level), expected.kana_entries(script, level=level))
            for method in ('confusing_pairs', 'reading_examples', 'sokuon_examples', 'word_meaning_examples'):
                self.assertEqual(getattr(actual, method)(script), getattr(expected, method)(script))
        for level in (None, 1, 2, 3):
            self.assertEqual(actual.matching_pairs(level=level), expected.matching_pairs(level=level))
        for level in (1, 2, 3, 4):
            self.assertEqual(actual.kana_level_label(level), expected.kana_level_label(level))
        self.assertEqual(actual.particles(), expected.particles())
        self.assertEqual(actual.beginner_patterns(), expected.beginner_patterns())
        for call in (lambda: actual.kana_entries('invalid'), lambda: actual.kana_entries('hiragana', level=4),
                     lambda: actual.kana_level_label(0), lambda: actual.reading_examples('invalid')):
            with self.assertRaises(ValueError):
                call()

    def test_tables_items_relations_and_exact_safe_filter(self):
        db = self.database()
        with db.read_connection() as connection:
            tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertTrue({'learning_items', 'item_relations', 'study_sessions', 'answer_attempts',
                         'legacy_wrong_answers', 'app_metadata'} <= tables)
        item = db.items(kind='kana', script='hiragana', text='し')[0]
        self.assertEqual(item['romaji'], 'shi')
        self.assertEqual(set(item), {'item_id', 'kind', 'script', 'text', 'romaji', 'reading', 'meaning',
                                     'note', 'level', 'source', 'examples', 'payload'})
        self.assertEqual(len(db.items(kind='kana', text='shi')), 2)
        self.assertEqual(db.items(text="' OR 1=1 --"), [])
        self.assertEqual(len(db.relations()), 10)
        self.assertTrue(all(row['source'] for row in db.relations()))
        self.assertEqual(db.items(), self.database().items())

    def test_migration_retains_counts_values_backups_and_is_idempotent(self):
        wrong = {'し': {'romaji': 'shi', 'count': 7, 'last_answer': 'chi'},
                 'unknown': {'romaji': 'legacy', 'count': 2, 'last_answer': 'x'}}
        history = {'sessions': [{'title': '히라가나', 'mode': 'romaji:hiragana:level1',
                                 'correct': 8, 'questions': 10, 'created_at': '2026-10-01T09:00:00'}]}
        wp, hp = self.write_json('wrong.json', wrong), self.write_json('history.json', history)
        db = self.database(legacy_wrong_path=wp, legacy_history_path=hp)
        self.assertEqual(self.module.SQLiteWrongAnswerStore(db).load(), wrong)
        self.assertEqual(db.sessions(), history['sessions'])
        for path in (wp, hp):
            self.assertEqual(Path(str(path) + '.bak').read_bytes(), path.read_bytes())
        Path(str(wp) + '.bak').write_text('existing backup', encoding='utf-8')
        db = self.database(legacy_wrong_path=wp, legacy_history_path=hp)
        self.assertEqual(db.wrong_answers(limit=100)[0]['count'], 7)
        self.assertEqual(len(db.sessions()), 1)
        self.assertEqual(Path(str(wp) + '.bak').read_text(encoding='utf-8'), 'existing backup')

    def test_migration_validates_all_files_before_writing_and_can_retry(self):
        wp = self.write_json('wrong.json', {'し': {'romaji': 'shi', 'count': 3, 'last_answer': 'x'}})
        hp = self.write_json('history.json', {'sessions': [{'title': 'bad'}]})
        with self.assertRaises(ValueError):
            self.database(legacy_wrong_path=wp, legacy_history_path=hp)
        self.assertFalse(Path(str(wp) + '.bak').exists())
        hp.write_text('{"sessions": []}', encoding='utf-8')
        db = self.database(legacy_wrong_path=wp, legacy_history_path=hp)
        self.assertEqual(db.wrong_answers()[0]['count'], 3)

    def test_malformed_nested_wrong_values_are_rejected(self):
        invalid = [[], {'し': []}, {'し': {'romaji': 'shi', 'count': -1, 'last_answer': 'x'}},
                   {'し': {'romaji': 'shi', 'count': True, 'last_answer': 'x'}},
                   {'し': {'romaji': 'shi', 'count': '2', 'last_answer': 'x'}}]
        for value in invalid:
            with self.subTest(value=value):
                wp = self.write_json('wrong.json', value)
                with self.assertRaises(ValueError):
                    self.database(legacy_wrong_path=wp)

    def test_malformed_json_and_inaccessible_original_are_not_hidden(self):
        wp = self.root / 'wrong.json'
        wp.write_text('{', encoding='utf-8')
        with self.assertRaises(ValueError):
            self.database(legacy_wrong_path=wp)
        with self.assertRaises(OSError):
            self.database(legacy_wrong_path=self.root)

    def test_wrong_counts_separate_types_script_dates_limit_and_legacy(self):
        wp = self.write_json('wrong.json', {'し': {'romaji': 'shi', 'count': 4, 'last_answer': 'legacy'}})
        db = self.database(legacy_wrong_path=wp)
        db.record_attempt('し', 'shi', 'chi', is_correct=False, created_at='2026-10-01T09:00:00')
        db.record_attempt('し', 'shi', 'shi', is_correct=True, created_at='2026-10-01T10:00:00')
        db.record_attempt('シ', 'shi', 'chi', is_correct=False, created_at='2026-10-02T00:00:00')
        db.record_attempt('し', 'shi', 'x', is_correct=False, created_at='2026-10-03T00:00:00')
        db.record_attempt('がっこう', '학교', '우표', is_correct=False, question_kind='meaning',
                          created_at='2026-10-01T09:00:00')
        rows = db.wrong_answers(script='hiragana', kind='reading', limit=1)
        self.assertEqual((rows[0]['count'], rows[0]['legacy_count'], rows[0]['last_answer']), (6, 4, 'x'))
        rows = db.wrong_answers(script='hiragana', kind='reading', start='2026-10-01', end='2026-10-03')
        self.assertEqual((rows[0]['count'], rows[0]['legacy_count']), (1, 0))
        self.assertEqual(db.wrong_answers(kind='meaning')[0]['expected'], '학교')
        self.assertEqual(db.wrong_answers(limit=0), [])
        with self.assertRaises(ValueError):
            db.wrong_answers(limit=-1)

    def test_wrong_store_review_excludes_meaning_and_ambiguous_legacy(self):
        wp = self.write_json('wrong.json', {'し': {'romaji': 'shi', 'count': 2, 'last_answer': 'x'},
                                           'がっこう': {'romaji': '학교', 'count': 1, 'last_answer': 'x'},
                                           'ambiguous': {'romaji': '학교', 'count': 3, 'last_answer': 'x'},
                                           'custom': {'romaji': 'custom', 'count': 1, 'last_answer': 'x'}})
        db = self.database(legacy_wrong_path=wp)
        store = self.module.SQLiteWrongAnswerStore(db)
        store.record('ねこ', '고양이', '개')
        store.record('ツ', 'tsu', 'su')
        self.assertEqual(store.as_entries(), (('し', 'shi'), ('custom', 'custom'), ('ツ', 'tsu')))
        self.assertEqual(store.load()['し']['count'], 2)
        self.assertEqual(db.wrong_answers(kind='meaning')[0]['expected'], '학교')

    def test_history_pending_attempts_links_and_begin_session(self):
        db = self.database()
        store = self.module.SQLiteStudyHistoryStore(db)
        orphan = store.record_attempt('し', 'shi', 'x', is_correct=False)
        store.begin_session()
        first = store.record_attempt('し', 'shi', 'shi', is_correct=True)
        second = store.record_attempt('シ', 'shi', 'x', is_correct=False)
        store.record_session('가타카나', 'romaji:katakana:level1', correct=1, total=2,
                             created_at='2026-10-01T09:00:00')
        with db.read_connection() as connection:
            links = dict(connection.execute('SELECT attempt_id, session_id FROM answer_attempts'))
        self.assertIsNone(links[orphan])
        self.assertEqual(links[first], links[second])
        self.assertIsNotNone(links[first])
        self.assertEqual(store.load()[0]['questions'], 2)
        self.assertEqual(db.sessions(script='katakana', start='2026-10-01', end='2026-10-02'), store.load())
        self.assertEqual(db.sessions(script='hiragana'), [])

    def test_failed_history_transaction_retains_pending_attempts(self):
        db = self.database()
        store = self.module.SQLiteStudyHistoryStore(db)
        attempt = store.record_attempt('し', 'shi', 'x', is_correct=False)
        with db.connection() as connection:
            connection.execute("CREATE TRIGGER fail_history BEFORE INSERT ON study_sessions BEGIN SELECT RAISE(ABORT, 'test'); END")
        with self.assertRaises(sqlite3.DatabaseError):
            store.record_session('히라가나', 'romaji', correct=0, total=1)
        with db.connection() as connection:
            connection.execute('DROP TRIGGER fail_history')
        store.record_session('히라가나', 'romaji', correct=0, total=1)
        with db.read_connection() as connection:
            self.assertIsNotNone(connection.execute('SELECT session_id FROM answer_attempts WHERE attempt_id=?', (attempt,)).fetchone()[0])

    def test_clear_preserves_attempts_and_history_but_resets_wrong_counts(self):
        db = self.database()
        wrong = self.module.SQLiteWrongAnswerStore(db)
        history = self.module.SQLiteStudyHistoryStore(db)
        history.record_attempt('し', 'shi', 'x', is_correct=False)
        history.record_session('히라가나', 'romaji', correct=0, total=1)
        before = history.load()
        wrong.clear()
        self.assertEqual(wrong.load(), {})
        self.assertEqual(history.load(), before)
        with db.read_connection() as connection:
            self.assertEqual(connection.execute('SELECT count(*) FROM answer_attempts').fetchone()[0], 1)
        wrong.record('し', 'shi', 'x')
        self.assertEqual(wrong.load()['し']['count'], 1)

    def test_readonly_connection_blocks_writes_and_constraints_reject_invalid_rows(self):
        db = self.database()
        with db.read_connection() as connection:
            with self.assertRaises(sqlite3.OperationalError):
                connection.execute('DELETE FROM learning_items')
        with self.assertRaises(sqlite3.IntegrityError):
            with db.connection() as connection:
                connection.execute("INSERT INTO answer_attempts(symbol,expected,answer,is_correct,question_kind,mode,created_at) VALUES('し','shi','x',2,'reading','','2026-10-01')")
        attempt = db.record_attempt('unknown', 'value', 'x', is_correct=False)
        with db.read_connection() as connection:
            self.assertIsNone(connection.execute('SELECT item_id FROM answer_attempts WHERE attempt_id=?', (attempt,)).fetchone()[0])

    def test_backups_with_different_existing_content_get_unique_suffix(self):
        wp = self.write_json('wrong.json', {'し': {'romaji': 'shi', 'count': 2, 'last_answer': 'x'}})
        backup = Path(str(wp) + '.bak')
        backup.write_text('earlier backup', encoding='utf-8')
        self.database(legacy_wrong_path=wp)
        self.assertEqual(backup.read_text(encoding='utf-8'), 'earlier backup')
        self.assertEqual(Path(str(wp) + '.bak.1').read_bytes(), wp.read_bytes())

    def test_corrupted_attempt_dates_are_not_silently_filtered(self):
        db = self.database()
        db.record_attempt('し', 'shi', '?', is_correct=False)
        with db.connection() as connection:
            connection.execute("UPDATE answer_attempts SET created_at='bad-date'")
        for query in (db.attempts, db.wrong_answers):
            for conditions in ({}, {'start': '2026-10-08', 'end': '2026-10-09'}):
                with self.subTest(query=query.__name__, conditions=conditions):
                    with self.assertRaises(ValueError):
                        query(**conditions)

    def test_attempt_date_filters_normalize_iso_formats_and_timezones(self):
        db = self.database()
        aware = datetime(2026, 10, 8, 0, 15).astimezone().astimezone(timezone(timedelta(hours=12))).isoformat()
        for created_at in ('2026-10-08 00:15:00', aware):
            attempt_id = db.record_attempt('し', 'shi', '?', is_correct=False)
            with db.connection() as connection:
                connection.execute('UPDATE answer_attempts SET created_at=? WHERE attempt_id=?', (created_at, attempt_id))
        conditions = {'start': '2026-10-08T00:10:00', 'end': '2026-10-08T00:20:00'}
        self.assertEqual(len(db.attempts(**conditions)), 2)
        self.assertEqual(db.wrong_answers(**conditions)[0]['count'], 2)

    def test_particle_attempt_resolves_particle_and_attempt_filters_preserve_all_answers(self):
        db = self.database()
        first = db.record_attempt('は', '은/는', '이/가', is_correct=False, question_kind='particle',
                                  created_at='2026-10-01T08:00:00')
        db.record_attempt('は', '은/는', '은/는', is_correct=True, question_kind='particle',
                          created_at='2026-10-02T00:00:00')
        db.record_attempt('ハ', 'ha', 'ha', is_correct=True, created_at='2026-10-01T08:00:00')
        attempts = db.attempts(script='hiragana', start='2026-10-01', end='2026-10-02')
        self.assertEqual(len(attempts), 1)
        self.assertEqual(attempts[0]['attempt_id'], first)
        self.assertEqual(attempts[0]['item_id'], 'particle::は')
        self.assertEqual(db.wrong_answers(kind='particle')[0]['count'], 1)

    def test_ambiguous_known_symbol_does_not_enter_reading_review(self):
        wp = self.write_json('wrong.json', {'し': {'romaji': 'unmatched', 'count': 1, 'last_answer': 'x'}})
        db = self.database(legacy_wrong_path=wp)
        self.assertEqual(self.module.SQLiteWrongAnswerStore(db).as_entries(), ())
        self.assertEqual(db.wrong_answers()[0]['question_kind'], 'unknown')

    def test_history_script_filter_uses_legacy_title_and_marker_skips_corrupted_original(self):
        hp = self.write_json('history.json', {'sessions': [
            {'title': '히라가나 연습', 'mode': 'romaji', 'correct': 2, 'questions': 3,
             'created_at': '2026-10-01T09:00:00'}]})
        self.database(legacy_history_path=hp)
        hp.write_text('{', encoding='utf-8')
        db = self.database(legacy_history_path=hp)
        self.assertEqual(len(db.sessions(script='hiragana')), 1)

    def test_wrong_store_load_uses_latest_expected_and_answer_with_combined_count(self):
        db = self.database()
        store = self.module.SQLiteWrongAnswerStore(db)
        store.record('ひ', 'hi', 'x')
        store.record('ひ', 'hi', 'y')
        store.record('ひ', '불', '물')
        self.assertEqual(store.load()['ひ'], {'romaji': '불', 'count': 3, 'last_answer': '물'})

    def test_explicit_mode_script_takes_precedence_over_conflicting_title(self):
        db = self.database()
        self.module.SQLiteStudyHistoryStore(db).record_session('히라가나 표시', 'romaji:katakana:level1',
                                                              correct=1, total=1)
        self.assertEqual(len(db.sessions(script='katakana')), 1)
        self.assertEqual(db.sessions(script='hiragana'), [])

    def test_migration_database_failure_rolls_back_all_counts_and_marker(self):
        db = self.database()
        wp = self.write_json('wrong.json', {'し': {'romaji': 'shi', 'count': 2, 'last_answer': 'x'},
                                           'い': {'romaji': 'i', 'count': 3, 'last_answer': 'y'}})
        with db.connection() as connection:
            connection.execute("CREATE TRIGGER fail_migration BEFORE INSERT ON legacy_wrong_answers WHEN NEW.symbol='い' BEGIN SELECT RAISE(ABORT,'test'); END")
        with self.assertRaises(sqlite3.DatabaseError):
            self.database(legacy_wrong_path=wp)
        self.assertEqual(db.wrong_answers(), [])
        with db.connection() as connection:
            self.assertIsNone(connection.execute("SELECT value FROM app_metadata WHERE key='legacy_wrong_migrated'").fetchone())
            connection.execute('DROP TRIGGER fail_migration')
        db = self.database(legacy_wrong_path=wp)
        self.assertEqual(sum(row['count'] for row in db.wrong_answers()), 5)

    def test_unwritable_backup_does_not_commit_migration(self):
        db = self.database()
        wp = self.write_json('wrong.json', {'し': {'romaji': 'shi', 'count': 2, 'last_answer': 'x'}})
        Path(str(wp) + '.bak').mkdir()
        with self.assertRaises(OSError):
            self.database(legacy_wrong_path=wp)
        self.assertEqual(db.wrong_answers(), [])
        with db.read_connection() as connection:
            self.assertIsNone(connection.execute("SELECT value FROM app_metadata WHERE key='legacy_wrong_migrated'").fetchone())

    def test_explicit_reading_with_unknown_expected_is_excluded_from_review(self):
        db = self.database()
        db.record_attempt('し', 'unmatched', 'x', is_correct=False)
        db.record_attempt('ねこ', '고양이', '개', is_correct=False)
        self.assertEqual(self.module.SQLiteWrongAnswerStore(db).as_entries(), ())

    def test_review_order_ignores_cleared_and_correct_attempts(self):
        db = self.database()
        store = self.module.SQLiteWrongAnswerStore(db)
        store.record('し', 'shi', 'x')
        store.record('い', 'i', 'x')
        store.clear()
        db.record_attempt('し', 'shi', 'shi', is_correct=True)
        store.record('い', 'i', 'x')
        store.record('し', 'shi', 'x')
        self.assertEqual(list(store.load()), ['い', 'し'])
        self.assertEqual(store.as_entries(), (('い', 'i'), ('し', 'shi')))


if __name__ == '__main__':
    unittest.main()
