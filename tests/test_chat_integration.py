# SQLite 답안 기록과 CLI·GUI 학습 질문의 연결 및 실패 경계를 검증한다.
import io
import inspect
import json
import os
import sqlite3
import tempfile
import threading
import time
import tkinter as tk
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from kana_trainer import cli, composition
from kana_trainer.application import build_multiple_choice, build_particle_meaning_choice, build_word_meaning_choice
from kana_trainer.chat import ChatResponse
from kana_trainer.content import StaticKanaContentRepository
from kana_trainer.database import LearningDatabase, SQLiteStudyHistoryStore, SQLiteWrongAnswerStore
from kana_trainer.gui import KanaTrainerApp, create_gui_app, run_gui
from kana_trainer.session import LearningSessionService
from kana_trainer.settings import SettingsStore


class IntegrationFixture(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.base = Path(temporary.name)
        environment = patch.dict(os.environ, {
            'KANA_TRAINER_DB_PATH': str(self.base / 'learning.db'),
            'KANA_TRAINER_WRONG_PATH': str(self.base / 'wrong.json'),
            'KANA_TRAINER_HISTORY_PATH': str(self.base / 'history.json'),
        })
        environment.start()
        self.addCleanup(environment.stop)
        self.database = LearningDatabase(self.base / 'direct.db')
        self.wrong = SQLiteWrongAnswerStore(self.database)
        self.history = SQLiteStudyHistoryStore(self.database)


class ChatIntegrationTests(IntegrationFixture):
    def test_default_factories_use_sqlite_and_import_legacy_json(self):
        (self.base / 'wrong.json').write_text(json.dumps({'し': {'romaji': 'shi', 'count': 2, 'last_answer': 'si'}}), encoding='utf-8')
        (self.base / 'history.json').write_text(json.dumps({'sessions': [{'title': '히라가나', 'mode': 'romaji', 'correct': 1, 'questions': 2, 'created_at': '2026-10-01T12:00:00'}]}), encoding='utf-8')
        store = composition.create_wrong_answer_store()
        self.assertIsInstance(store, SQLiteWrongAnswerStore)
        self.assertEqual(store.database.path, self.base / 'learning.db')
        self.assertEqual(store.load()['し']['count'], 2)
        self.assertEqual(len(composition.create_study_history_store().load()), 1)
        self.assertEqual(composition.create_kana_content_repository().database.path, store.database.path)
        self.assertTrue((self.base / 'wrong.json.bak').exists())
        with patch.dict(os.environ, {'KANA_TRAINER_DB_PATH': str(self.base / 'other.db')}):
            self.assertEqual(composition.create_wrong_answer_store().database.path, self.base / 'other.db')

    def test_default_database_path_is_in_user_home(self):
        self.assertTrue(hasattr(composition, 'default_database_path'))
        with patch.dict(os.environ, {'KANA_TRAINER_DB_PATH': ''}):
            self.assertEqual(composition.default_database_path(), Path.home() / '.kana-trainer' / 'learning.db')

    def test_typed_answers_link_completed_session_and_preserve_abandoned_attempt(self):
        service = LearningSessionService(self.wrong, self.history)
        self.assertTrue(hasattr(service, 'record_answer'))
        service.begin_session()
        service.record_answer('し', 'shi', 'x', is_correct=False, question_kind='reading', mode='romaji')
        service.begin_session()
        service.record_answer('し', 'shi', 'shi', is_correct=True, question_kind='reading', mode='romaji')
        service.record_answer('がっこう', '학교', 'x', is_correct=False, question_kind='meaning', mode='word')
        service.record_session('학습', 'word', correct=1, total=2)
        attempts = self.database.attempts()
        self.assertEqual(len(attempts), 3)
        self.assertIsNone(attempts[0]['session_id'])
        self.assertEqual(attempts[1]['session_id'], attempts[2]['session_id'])
        self.assertIsNotNone(attempts[1]['session_id'])
        self.assertEqual(self.wrong.load()['し']['count'], 1)
        self.assertEqual(self.wrong.as_entries(), (('し', 'shi'),))

    def test_all_cli_quiz_loops_record_correct_and_wrong_typed_answers(self):
        content = StaticKanaContentRepository()
        entries = (('あ', 'a'), ('い', 'i'), ('う', 'u'), ('え', 'e'))
        items = content.word_meaning_examples('hiragana')[:4]
        runners = (
            ('reading', 'a', lambda: cli.run_romaji_quiz('학습', entries[:1], self.wrong, history_store=self.history, count=1)),
            ('reading', 'a', lambda: cli.run_romaji_game('학습', entries[:1], self.wrong, history_store=self.history, count=1)),
            ('reading', '1', lambda: cli.run_choice_quiz('학습', entries, self.wrong, history_store=self.history, count=1)),
            ('meaning', '1', lambda: cli.run_word_meaning_game('학습', items, self.wrong, history_store=self.history, count=1)),
            ('reading', '1', lambda: cli.run_matching_quiz(self.wrong, history_store=self.history, content=content, count=1)),
            ('particle', '1', lambda: cli.run_particle_meaning_quiz(history_store=self.history, content=content, count=1)),
            ('reading', 'kyou', lambda: cli.run_example_romaji_quiz(self.wrong, history_store=self.history, content=content, count=1)),
            ('reading', '1', lambda: cli.run_confusing_character_quiz(self.wrong, history_store=self.history, content=content, count=1)),
        )
        for kind, correct_answer, runner in runners:
            for correct in (True, False):
                with self.subTest(runner=runner, correct=correct):
                    before = len(self.database.attempts())
                    def choices(expected, pool):
                        return sorted(build_multiple_choice(expected, pool), key=lambda item: item[1] != expected)
                    def meanings(expected, pool):
                        return sorted(build_word_meaning_choice(expected, pool), key=lambda item: item != expected)
                    def particles(expected, pool):
                        return sorted(build_particle_meaning_choice(expected, pool), key=lambda item: item[1] != expected)
                    with (patch('builtins.input', return_value=correct_answer if correct else 'x'),
                          patch('kana_trainer.cli.build_multiple_choice', side_effect=choices),
                          patch('kana_trainer.cli.build_word_meaning_choice', side_effect=meanings),
                          patch('kana_trainer.cli.build_particle_meaning_choice', side_effect=particles),
                          patch('kana_trainer.cli.build_kana_question_items', side_effect=lambda pool, count: list(pool)),
                          patch('kana_trainer.practice.build_example_question_items', return_value=[('읽기', '히라가나', 'きょう', 'kyou', '쿄우', '오늘')]),
                          redirect_stdout(io.StringIO())):
                        runner()
                    attempts = self.database.attempts()
                    self.assertEqual(len(attempts), before + 1)
                    self.assertEqual(attempts[-1]['is_correct'], int(correct))
                    self.assertEqual(attempts[-1]['question_kind'], kind)
                    self.assertIsNotNone(attempts[-1]['session_id'])
                    self.assertTrue(attempts[-1]['mode'])
                    self.assertEqual(self.database.sessions()[-1]['correct'], int(correct))

    def test_cli_question_uses_real_registered_database(self):
        with redirect_stdout(io.StringIO()) as output:
            self.assertEqual(cli.main(['--ask', 'し 읽기']), 0)
        self.assertIn('shi', output.getvalue())
        self.assertIn('내장 학습자료', output.getvalue())

    def test_cli_ask_is_exclusive_with_demo_and_gui(self):
        for other in ('--demo', '--gui'):
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
                cli.main(['--ask', '질문', other])
            self.assertEqual(error.exception.code, 2)

    def test_cli_menu_eleven_opens_questions(self):
        with (patch('builtins.input', side_effect=['11', 'し 읽기', '0', '0']),
              redirect_stdout(io.StringIO()) as output):
            self.assertEqual(cli.main([]), 0)
        self.assertIn('학습 질문', output.getvalue())
        self.assertIn('shi', output.getvalue())

    def test_cli_interruption_keeps_answers_without_completed_session(self):
        with (patch('kana_trainer.practice.build_kana_question_items', return_value=[('あ', 'a'), ('い', 'i')]),
              patch('builtins.input', side_effect=['a', EOFError]), redirect_stdout(io.StringIO())):
            with self.assertRaises(EOFError):
                cli.run_romaji_quiz('학습', (('あ', 'a'), ('い', 'i')), self.wrong, history_store=self.history, count=2)
        self.assertEqual(len(self.database.attempts()), 1)
        self.assertIsNone(self.database.attempts()[0]['session_id'])
        self.assertEqual(self.database.sessions(), [])

    def test_cli_ask_renders_labels_and_exit_codes(self):
        self.assertTrue(hasattr(cli, 'create_chat_service'))
        for code, expected in [('OK', 0), ('NO_DATA', 0), ('UNKNOWN', 1), ('AMBIGUOUS', 1),
                               ('INVALID_CONDITION', 1), ('NOT_FOUND', 1), ('MULTI_INTENT', 1), ('DATABASE_ERROR', 2)]:
            response = ChatResponse(code, '응답입니다.', sources=({'label': '내장 자료', 'source': 'private.file'},), suggestions=('조사 は 설명',))
            with (patch('kana_trainer.cli.create_chat_service') as factory, redirect_stdout(io.StringIO()) as output):
                factory.return_value.ask.return_value = response
                self.assertEqual(cli.main(['--ask', 'し 읽기']), expected)
            self.assertIn('응답입니다.', output.getvalue())
            self.assertIn('내장 자료', output.getvalue())
            self.assertIn('조사 は 설명', output.getvalue())
            self.assertNotIn('private.file', output.getvalue())

    def test_cli_storage_initialization_failure_is_reported(self):
        (self.base / 'wrong.json').write_text('invalid json', encoding='utf-8')
        with redirect_stderr(io.StringIO()) as error, redirect_stdout(io.StringIO()):
            self.assertEqual(cli.main(['--demo']), 2)
        self.assertIn('학습', error.getvalue())

    def test_cli_interactive_question_returns_to_menu(self):
        self.assertTrue(hasattr(cli, 'run_chat_menu'))
        with patch('builtins.input', side_effect=['し 읽기', '/back']), redirect_stdout(io.StringIO()) as output:
            service = type('Chat', (), {'ask': lambda self, value: ChatResponse('OK', 'shi.')})()
            cli.run_chat_menu(service)
        self.assertIn('shi.', output.getvalue())


class GuiChatIntegrationTests(IntegrationFixture):
    def make_app(self, chat=None):
        try:
            root = tk.Tk()
        except tk.TclError as error:
            self.skipTest(str(error))
        def cleanup():
            try:
                if root.winfo_exists():
                    root.destroy()
            except tk.TclError:
                pass
        self.addCleanup(cleanup)
        if chat is not None:
            self.assertIn('chat_service', inspect.signature(KanaTrainerApp).parameters)
        kwargs = {} if chat is None else {'chat_service': chat}
        app = KanaTrainerApp(root, settings_store=SettingsStore(self.base / 'settings.json'),
                             content=StaticKanaContentRepository(), wrong_answers=self.wrong,
                             study_history=self.history, **kwargs)
        root.update()
        return app

    def pump(self, app, predicate):
        deadline = time.monotonic() + 3
        while not predicate() and time.monotonic() < deadline:
            app.root.update()
            time.sleep(.01)
        self.assertTrue(predicate())

    def test_gui_all_handlers_record_typed_answers_and_abort_without_session(self):
        app = self.make_app()
        self.assertTrue(hasattr(app.learning_service, 'record_answer'))
        starts = (
            ('reading', lambda: app.start_romaji_quiz('학습', (('あ', 'a'),))),
            ('meaning', lambda: app.start_word_meaning_game('학습', app.content.word_meaning_examples('hiragana')[:4])),
            ('reading', lambda: app.start_choice_quiz('학습', app.content.kana_entries('hiragana'))),
            ('reading', app.start_matching_quiz), ('particle', app.start_particle_meaning_quiz),
            ('reading', app.start_example_romaji_quiz), ('reading', app.start_confusing_character_quiz),
        )
        for kind, start in starts:
            for correct in (True, False):
                with self.subTest(kind=kind, start=start, correct=correct):
                    start()
                    app.session.count = 1
                    answer = app.session.expected_romaji
                    if app.session.choices:
                        answer = next(str(index) for index, choice in enumerate(app.session.choices, 1)
                                      if (choice[1] if isinstance(choice, tuple) else choice) == app.session.expected_romaji)
                    before = len(self.database.attempts())
                    app.submit_value(answer if correct else 'wrong')
                    attempts = self.database.attempts()
                    self.assertEqual(len(attempts), before + 1)
                    self.assertEqual(attempts[-1]['question_kind'], kind)
                    self.assertEqual(attempts[-1]['is_correct'], int(correct))
                    self.assertIsNotNone(attempts[-1]['session_id'])
                    self.assertEqual(self.database.sessions()[-1]['correct'], int(correct))
        app.start_romaji_quiz('중단', (('あ', 'a'), ('い', 'i')))
        app.submit_value('wrong')
        app.show_main_menu()
        self.assertIsNone(self.database.attempts()[-1]['session_id'])
        app.start_wrong_answer_review()
        app.session.count = 1
        app.submit_value('wrong')
        self.assertIsNotNone(self.database.attempts()[-1]['session_id'])
        self.assertIsNone(self.database.attempts()[-2]['session_id'])

    def test_gui_question_runs_off_main_thread_and_renders_completion(self):
        seen = []
        release = threading.Event()
        def ask(message):
            seen.append(threading.get_ident())
            release.wait(2)
            return ChatResponse('OK', '비동기 응답.', sources=({'label': '학습 자료', 'source': 'hidden'},), suggestions=('조사 は 설명',))
        app = self.make_app(type('Chat', (), {'ask': staticmethod(ask)})())
        app.show_chat()
        app.submit_value('し 읽기')
        self.assertTrue(app.chat_busy)
        app.submit_value('중복')
        release.set()
        self.pump(app, lambda: not app.chat_busy)
        self.assertEqual(len(seen), 1)
        self.assertNotEqual(seen[0], threading.get_ident())
        output = app.output.get('1.0', tk.END)
        self.assertIn('비동기 응답.', output)
        self.assertIn('학습 자료', output)
        self.assertIn('조사 は 설명', output)
        self.assertNotIn('hidden', output)

    def test_gui_back_discards_stale_result(self):
        release, done = threading.Event(), threading.Event()
        def ask(message):
            release.wait(2)
            done.set()
            return ChatResponse('OK', '오래된 응답.')
        app = self.make_app(type('Chat', (), {'ask': staticmethod(ask)})())
        app.show_chat()
        app.submit_value('질문')
        app.show_main_menu()
        app.show_chat()
        release.set()
        self.pump(app, done.is_set)
        app.poll_chat_results()
        self.assertNotIn('오래된 응답.', app.output.get('1.0', tk.END))
        self.assertFalse(app.chat_busy)

    def test_gui_destroy_during_worker_does_not_touch_tk_from_worker(self):
        for direct in (True, False):
            release, done = threading.Event(), threading.Event()
            def ask(message):
                release.wait(2)
                done.set()
                return ChatResponse('OK', '응답.')
            app = self.make_app(type('Chat', (), {'ask': staticmethod(ask)})())
            app.show_chat()
            app.submit_value('질문')
            if direct:
                app.root.destroy()
            else:
                app.close()
            self.assertTrue(app._closed)
            self.assertIsNone(app.chat_after_id)
            release.set()
            self.assertTrue(done.wait(2))
            app.poll_chat_results()

    def test_gui_write_failure_stops_quiz_and_exposes_message(self):
        app = self.make_app()
        app.start_romaji_quiz('학습', (('あ', 'a'), ('い', 'i')))
        with patch.object(self.history, 'record_attempt', side_effect=sqlite3.OperationalError('locked')):
            app.submit_value('a')
        self.assertIsNone(app.session)
        self.assertIn('저장', app.output.get('1.0', tk.END))
        self.assertIn('중단', app.status_var.get())
        app.submit_value('a')
        self.assertEqual(self.database.attempts(), [])

    def test_gui_failed_completed_session_keeps_answer_and_does_not_retry(self):
        app = self.make_app()
        app.start_romaji_quiz('학습', (('あ', 'a'),))
        with patch.object(self.history, 'record_session', side_effect=sqlite3.OperationalError('locked')):
            app.submit_value('a')
        self.assertIsNone(app.session)
        self.assertEqual(len(self.database.attempts()), 1)
        self.assertIsNone(self.database.attempts()[0]['session_id'])
        app.submit_value('')
        app.start_romaji_quiz('새 학습', (('あ', 'a'),))
        app.submit_value('a')
        self.assertIsNone(self.database.attempts()[0]['session_id'])
        self.assertIsNotNone(self.database.attempts()[1]['session_id'])

    def test_gui_factory_shares_single_database(self):
        app = self.make_app()
        with patch('kana_trainer.gui.create_settings_store', return_value=app.settings_store):
            composed = create_gui_app(app.root)
        app.root.update()
        self.assertIs(composed.content.database, composed.store.database)
        self.assertIs(composed.store.database, composed.history_store.database)
        self.assertIs(composed.history_store.database, composed.chat_service.database)

    def test_gui_initialization_failure_is_visible_and_closes_root(self):
        app = self.make_app()
        with (patch('kana_trainer.gui.tk.Tk', return_value=app.root),
              patch('kana_trainer.gui.create_gui_app', side_effect=ValueError('invalid JSON')),
              patch('kana_trainer.gui.messagebox.showerror') as alert):
            self.assertEqual(run_gui(), 2)
        alert.assert_called_once()
        self.assertTrue(app._closed)

    def test_gui_setting_save_failure_still_closes_root(self):
        app = self.make_app()
        with (patch.object(app.settings_store, 'save', side_effect=OSError('denied')),
              patch('kana_trainer.gui.messagebox.showerror') as alert):
            app.close()
        alert.assert_called_once()
        self.assertTrue(app._closed)

    def test_gui_worker_failure_clears_busy_and_exposes_message(self):
        def ask(message):
            raise RuntimeError('worker failed')
        app = self.make_app(type('Chat', (), {'ask': staticmethod(ask)})())
        app.show_chat()
        app.submit_value('질문')
        self.pump(app, lambda: not app.chat_busy)
        self.assertIn('처리할 수 없습니다', app.output.get('1.0', tk.END))

    def test_submit_cancels_pending_scheduled_focus_before_direct_destroy(self):
        app = self.make_app()
        if app.focus_after_id is not None:
            app.root.after_cancel(app.focus_after_id)
        app.focus_after_id = app.root.after(10000, app.focus_entry)
        callback = app.focus_after_id
        app.handler = lambda value: None
        app.submit_value('입력')
        self.assertNotIn(callback, app.root.tk.call('after', 'info'))


if __name__ == '__main__':
    unittest.main()
