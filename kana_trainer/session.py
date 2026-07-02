# 학습 세션의 기록 유스케이스와 진행 상태 계산을 제공한다.
from __future__ import annotations

from dataclasses import dataclass

from .domain import StudyHistorySummary
from .kana import KanaEntry
from .ports import StudyHistoryRepository, WrongAnswerRepository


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
        return self.study_history.summary()

    def study_history_lines(self) -> tuple[str, ...]:
        if self.study_history is None:
            return ("아직 학습 기록이 없습니다.",)
        return self.study_history.summary_lines()

    def unlocked_kana_level(self, script: str) -> int:
        if self.study_history is None:
            return 1
        return self.study_history.unlocked_kana_level(script)
