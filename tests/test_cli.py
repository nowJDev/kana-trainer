# CLI 로마자 입력 게임 흐름을 검증한다.
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from kana_trainer.cli import run_choice_quiz, run_romaji_game, run_romaji_quiz, run_word_meaning_game
from kana_trainer.quiz import LearningSessionService, StudyHistoryStore, WrongAnswerStore


class CliRomajiGameTests(unittest.TestCase):
    def test_run_romaji_game_caps_stage_to_unique_entries_and_wins(self):
        entries = (("あ", "a"), ("い", "i"))
        with tempfile.TemporaryDirectory() as temp_dir:
            store = WrongAnswerStore(Path(temp_dir) / "wrong.json")
            history_store = StudyHistoryStore(Path(temp_dir) / "history.json")
            output = io.StringIO()

            with (
                patch("kana_trainer.practice.build_kana_question_items", return_value=list(entries)),
                patch("builtins.input", side_effect=["a", "i"]),
                redirect_stdout(output),
            ):
                run_romaji_game("히라가나 Lv.1 기본", entries, store, history_store=history_store, count=20)

            summary = LearningSessionService(study_history=history_store).study_history_summary()

        self.assertIsNotNone(summary)
        self.assertIn("목표: 2문제", output.getvalue())
        self.assertIn("게임 승리", output.getvalue())
        self.assertNotIn("문제 3/", output.getvalue())
        self.assertEqual(summary.total_correct, 2)
        self.assertEqual(summary.total_questions, 2)

    def test_run_romaji_game_stops_when_lives_reach_zero(self):
        entries = (("あ", "a"), ("い", "i"), ("う", "u"), ("え", "e"))
        with tempfile.TemporaryDirectory() as temp_dir:
            store = WrongAnswerStore(Path(temp_dir) / "wrong.json")
            history_store = StudyHistoryStore(Path(temp_dir) / "history.json")
            output = io.StringIO()

            with patch("builtins.input", side_effect=["x", "x", "x"]), redirect_stdout(output):
                run_romaji_game("히라가나 Lv.1 기본", entries, store, history_store=history_store, count=4)

            misses = store.load()
            summary = LearningSessionService(study_history=history_store).study_history_summary()

        self.assertIsNotNone(summary)
        self.assertIn("게임 종료", output.getvalue())
        self.assertIn("문제 3/4", output.getvalue())
        self.assertNotIn("문제 4/4", output.getvalue())
        self.assertEqual(len(misses), 3)
        self.assertEqual(summary.total_correct, 0)
        self.assertEqual(summary.total_questions, 4)

    def test_run_word_meaning_game_wins_with_unique_word_questions(self):
        items = (
            ("きょう", "kyou", "쿄우", "오늘/오늘날; 今日"),
            ("しゃしん", "shashin", "샤신", "사진"),
            ("りょこう", "ryokou", "료코-", "여행"),
            ("おちゃ", "ocha", "오챠", "차"),
        )
        with tempfile.TemporaryDirectory() as temp_dir:
            store = WrongAnswerStore(Path(temp_dir) / "wrong.json")
            history_store = StudyHistoryStore(Path(temp_dir) / "history.json")
            output = io.StringIO()

            with (
                patch("kana_trainer.practice.build_word_meaning_question_items", return_value=list(items[:2])),
                patch("kana_trainer.cli.build_word_meaning_choice", side_effect=[["오늘/오늘날; 今日", "사진", "여행", "차"], ["사진", "차", "여행", "오늘/오늘날; 今日"]]),
                patch("builtins.input", side_effect=["1", "1"]),
                redirect_stdout(output),
            ):
                run_word_meaning_game("히라가나 Lv.4 단어 뜻 맞히기", items, store, history_store=history_store, count=20)

            summary = LearningSessionService(study_history=history_store).study_history_summary()

        self.assertIsNotNone(summary)
        self.assertIn("게임 승리", output.getvalue())
        self.assertNotIn("문제 3/", output.getvalue())
        self.assertEqual(summary.total_correct, 2)
        self.assertEqual(summary.total_questions, 2)

    def test_run_choice_quiz_records_presenter_result(self):
        entries = (("あ", "a"), ("い", "i"), ("う", "u"), ("え", "e"))
        with tempfile.TemporaryDirectory() as temp_dir:
            store = WrongAnswerStore(Path(temp_dir) / "wrong.json")
            history_store = StudyHistoryStore(Path(temp_dir) / "history.json")
            output = io.StringIO()

            with (
                patch("kana_trainer.practice.build_romaji_question_items", return_value=[("あ", "a")]),
                patch("kana_trainer.cli.build_multiple_choice", return_value=list(entries)),
                patch("builtins.input", side_effect=["1"]),
                redirect_stdout(output),
            ):
                run_choice_quiz("히라가나 선택 Lv.1 기본", entries, store, history_store=history_store, count=1)

            summary = LearningSessionService(study_history=history_store).study_history_summary()

        self.assertIsNotNone(summary)
        self.assertIn("정답.", output.getvalue())
        self.assertEqual(summary.total_correct, 1)
        self.assertEqual(summary.total_questions, 1)

    def test_run_romaji_quiz_records_presenter_progress_and_wrong_answer(self):
        entries = (("あ", "a"), ("い", "i"))
        with tempfile.TemporaryDirectory() as temp_dir:
            store = WrongAnswerStore(Path(temp_dir) / "wrong.json")
            history_store = StudyHistoryStore(Path(temp_dir) / "history.json")
            output = io.StringIO()

            with (
                patch("kana_trainer.practice.build_kana_question_items", return_value=list(entries)),
                patch("builtins.input", side_effect=["a", "x"]),
                redirect_stdout(output),
            ):
                run_romaji_quiz("오답 복습", entries, store, history_store=history_store, count=2)

            misses = store.load()
            summary = LearningSessionService(study_history=history_store).study_history_summary()

        self.assertIsNotNone(summary)
        self.assertIn("최고 연속 정답 1", output.getvalue())
        self.assertEqual(misses["い"]["last_answer"], "x")
        self.assertEqual(summary.total_correct, 1)
        self.assertEqual(summary.total_questions, 2)


if __name__ == "__main__":
    unittest.main()
