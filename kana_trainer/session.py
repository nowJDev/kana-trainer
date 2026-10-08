# 학습 세션의 기록 유스케이스와 진행 상태 계산을 제공한다.
from __future__ import annotations

from dataclasses import dataclass

from .domain import (
    KanaEntry,
    StudyHistorySummary,
    StudySessionRecord,
    study_history_summary_lines,
    summarize_study_records,
    unlocked_kana_level_from_records,
)
from .ports import AnswerAttemptRepository, StudyHistoryRepository, WrongAnswerRepository


@dataclass(frozen=True)
class QuizProgress:
    correct: int = 0
    streak: int = 0
    best_streak: int = 0


def advance_quiz_progress(progress: QuizProgress, *, is_correct: bool) -> QuizProgress:
    if is_correct:
        streak = progress.streak + 1
        return QuizProgress(
            correct=progress.correct + 1,
            streak=streak,
            best_streak=max(progress.best_streak, streak),
        )
    return QuizProgress(correct=progress.correct, streak=0, best_streak=progress.best_streak)


class LearningSessionService:
    def __init__(
        self,
        wrong_answers: WrongAnswerRepository | None = None,
        study_history: StudyHistoryRepository | None = None,
    ):
        self.wrong_answers = wrong_answers
        self.study_history = study_history

    def begin_session(self) -> None:
        if isinstance(self.study_history, AnswerAttemptRepository):
            self.study_history.begin_session()

    def record_answer(self, symbol: str, expected: str, answer: str, *, is_correct: bool,
                      question_kind: str, mode: str) -> None:
        if isinstance(self.study_history, AnswerAttemptRepository):
            self.study_history.record_attempt(symbol, expected, answer, is_correct=is_correct,
                                              question_kind=question_kind, mode=mode)
        elif not is_correct:
            self.record_wrong_answer(symbol, expected, answer)

    def record_wrong_answer(self, symbol: str, expected: str, answer: str) -> None:
        if self.wrong_answers is None:
            return
        self.wrong_answers.record(symbol, expected, answer)

    def wrong_answer_entries(self) -> tuple[KanaEntry, ...]:
        if self.wrong_answers is None:
            return ()
        return self.wrong_answers.as_entries()

    def wrong_answer_data(self) -> dict[str, dict[str, object]]:
        if self.wrong_answers is None:
            return {}
        return self.wrong_answers.load()

    def record_session(self, title: str, mode: str, *, correct: int, total: int) -> None:
        if self.study_history is None:
            return
        self.study_history.record_session(title, mode, correct=correct, total=total)

    def study_history_summary(self) -> StudyHistorySummary | None:
        if self.study_history is None:
            return None
        return summarize_study_records(self._study_records())

    def study_history_lines(self) -> tuple[str, ...]:
        if self.study_history is None:
            return ("아직 학습 기록이 없습니다.",)
        return study_history_summary_lines(summarize_study_records(self._study_records()))

    def unlocked_kana_level(self, script: str) -> int:
        if self.study_history is None:
            return 1
        return unlocked_kana_level_from_records(self._study_records(), script)

    def _study_records(self) -> tuple[StudySessionRecord, ...]:
        if self.study_history is None:
            return ()
        return tuple(_study_record_from_item(item) for item in self.study_history.load())


def _study_record_from_item(item: dict[str, object]) -> StudySessionRecord:
    return StudySessionRecord(
        title=str(item.get("title", "알 수 없는 학습")),
        mode=str(item.get("mode", "")),
        correct=_safe_int(item.get("correct")),
        questions=_safe_int(item.get("questions")),
        created_at=str(item.get("created_at", "")),
    )


def _safe_int(value: object) -> int:
    try:
        return max(0, int(value))
    except (TypeError, ValueError):
        return 0
