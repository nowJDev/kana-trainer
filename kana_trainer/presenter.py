# 퀴즈 세션의 표시 상태와 답안 제출 결과를 조율한다.
from __future__ import annotations

from dataclasses import dataclass

from .application import choice_at_number, kana_choice_matches
from .domain import (
    ConfusingItem,
    ExampleItem,
    KanaEntry,
    KanaGameState,
    ParticleItem,
    ParticleMeaningChoice,
    WordMeaningItem,
    advance_kana_game_state,
    is_correct_romaji,
)
from .navigation import DEFAULT_QUESTION_COUNT


@dataclass
class QuizSession:
    title: str
    mode: str
    entries: tuple[KanaEntry, ...]
    count: int = DEFAULT_QUESTION_COUNT
    index: int = 0
    correct: int = 0
    streak: int = 0
    best_streak: int = 0
    expected_symbol: str = ""
    expected_romaji: str = ""
    choices: list[KanaEntry] | list[ParticleMeaningChoice] | list[str] | None = None
    question_entries: tuple[KanaEntry, ...] = ()
    confusing_items: tuple[ConfusingItem, ...] = ()
    current_hint: str = ""
    particle_items: tuple[ParticleItem, ...] = ()
    example_items: tuple[ExampleItem, ...] = ()
    word_meaning_items: tuple[WordMeaningItem, ...] = ()
    lives: int | None = None


@dataclass(frozen=True)
class AnswerResult:
    is_correct: bool
    correct_answer: str
    wrong_symbol: str
    wrong_expected: str
    wrong_answer: str
    finished: bool
    streak: int
    best_streak: int
    lives: int | None


def submit_romaji_answer(session: QuizSession, value: str) -> AnswerResult:
    is_correct = is_correct_romaji(value, session.expected_romaji)
    if session.lives is not None:
        _apply_game_result(session, is_correct=is_correct)
    elif is_correct:
        session.correct += 1
        session.streak += 1
        session.best_streak = max(session.best_streak, session.streak)
    else:
        session.streak = 0
    return _answer_result(session, is_correct=is_correct, correct_answer=session.expected_romaji, wrong_answer=value)


def submit_word_meaning_answer(session: QuizSession, value: str) -> AnswerResult:
    picked = choice_at_number(value, session.choices or ())
    is_correct = picked == session.expected_romaji
    _apply_game_result(session, is_correct=is_correct)
    return _answer_result(
        session,
        is_correct=is_correct,
        correct_answer=session.expected_romaji,
        wrong_answer=str(picked or value),
    )


def submit_choice_answer(
    session: QuizSession,
    value: str,
    *,
    compare_symbol: bool = False,
) -> AnswerResult:
    if session.choices is None:
        is_correct = False
    else:
        is_correct = kana_choice_matches(
            value,
            session.choices,
            expected_romaji=session.expected_romaji,
            expected_symbol=session.expected_symbol,
            compare_symbol=compare_symbol,
        )
    if is_correct:
        session.correct += 1
    correct_answer = session.expected_symbol if compare_symbol else session.expected_romaji
    return _answer_result(session, is_correct=is_correct, correct_answer=correct_answer, wrong_answer=value)


def session_finished(session: QuizSession) -> bool:
    if session.lives is not None and session.lives <= 0:
        return True
    return session.index >= session.count


def _apply_game_result(session: QuizSession, *, is_correct: bool) -> None:
    state = KanaGameState(
        total=session.count,
        lives=session.lives or 0,
        correct=session.correct,
        answered=session.index - 1,
        streak=session.streak,
        best_streak=session.best_streak,
    )
    state = advance_kana_game_state(state, is_correct=is_correct)
    session.correct = state.correct
    session.streak = state.streak
    session.best_streak = state.best_streak
    session.lives = state.lives


def _answer_result(
    session: QuizSession,
    *,
    is_correct: bool,
    correct_answer: str,
    wrong_answer: str,
) -> AnswerResult:
    return AnswerResult(
        is_correct=is_correct,
        correct_answer=correct_answer,
        wrong_symbol=session.expected_symbol,
        wrong_expected=session.expected_romaji,
        wrong_answer=wrong_answer,
        finished=session_finished(session),
        streak=session.streak,
        best_streak=session.best_streak,
        lives=session.lives,
    )
