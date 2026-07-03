# 기존 공개 퀴즈 API 호환을 위해 내부 헥사고날 레이어를 연결하는 legacy facade다.
from __future__ import annotations

from .composition import create_kana_content_repository
from .application import (
    build_confusing_question_items,
    build_example_question_items,
    build_kana_question_items,
    build_multiple_choice,
    build_particle_meaning_choice,
    build_particle_question_items,
    build_romaji_question_items,
    build_word_meaning_choice,
    build_word_meaning_question_items,
    choice_at_number,
    collect_confusing_items as _collect_confusing_items,
    collect_example_items as _collect_example_items,
    collect_word_meaning_items as _collect_word_meaning_items,
    find_entry_by_romaji,
    kana_choice_matches,
    random_prompt,
)
from .domain import (
    KANA_GAME_LIVES,
    KANA_LEVEL_UNLOCK_ACCURACY,
    ROMAJI_ALIASES,
    ConfusingItem,
    ExampleItem,
    KanaGameState,
    ParticleItem,
    ParticleMeaningChoice,
    Prompt,
    StudyHistorySummary,
    StudySessionRecord,
    StudyTitleSummary,
    WordMeaningItem,
    advance_kana_game_state,
    is_correct_romaji,
    kana_level_mode,
    normalize_romaji,
)
from .navigation import DEFAULT_QUESTION_COUNT, KANA_QUESTION_COUNT
from .practice import (
    PreparedQuizSession,
    prepare_choice_session,
    prepare_confusing_character_session as _prepare_confusing_character_session,
    prepare_example_romaji_session as _prepare_example_romaji_session,
    prepare_matching_session as _prepare_matching_session,
    prepare_particle_meaning_session as _prepare_particle_meaning_session,
    prepare_romaji_game_session,
    prepare_romaji_practice_session,
    prepare_word_meaning_game_session,
    prepare_wrong_answer_review_session,
)
from .session import LearningSessionService, QuizProgress, advance_quiz_progress
from .storage import StudyHistoryStore, WrongAnswerStore


def collect_word_meaning_items(script: str) -> tuple[WordMeaningItem, ...]:
    return _collect_word_meaning_items(script, create_kana_content_repository())


def collect_example_items() -> tuple[ExampleItem, ...]:
    return _collect_example_items(create_kana_content_repository())


def collect_confusing_items() -> tuple[ConfusingItem, ...]:
    return _collect_confusing_items(create_kana_content_repository())


def prepare_matching_session(
    *,
    level: int | None = None,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "matching",
) -> PreparedQuizSession:
    return _prepare_matching_session(create_kana_content_repository(), level=level, count=count, mode=mode)


def prepare_particle_meaning_session(
    *,
    count: int = DEFAULT_QUESTION_COUNT,
) -> PreparedQuizSession:
    return _prepare_particle_meaning_session(create_kana_content_repository(), count=count)


def prepare_example_romaji_session(
    *,
    count: int = DEFAULT_QUESTION_COUNT,
) -> PreparedQuizSession:
    return _prepare_example_romaji_session(create_kana_content_repository(), count=count)


def prepare_confusing_character_session(
    *,
    count: int = DEFAULT_QUESTION_COUNT,
) -> PreparedQuizSession:
    return _prepare_confusing_character_session(create_kana_content_repository(), count=count)


__all__ = [
    "ConfusingItem",
    "ExampleItem",
    "KANA_GAME_LIVES",
    "KANA_LEVEL_UNLOCK_ACCURACY",
    "KanaGameState",
    "LearningSessionService",
    "ParticleItem",
    "ParticleMeaningChoice",
    "PreparedQuizSession",
    "Prompt",
    "QuizProgress",
    "ROMAJI_ALIASES",
    "StudyHistoryStore",
    "StudyHistorySummary",
    "StudySessionRecord",
    "StudyTitleSummary",
    "WordMeaningItem",
    "WrongAnswerStore",
    "advance_kana_game_state",
    "advance_quiz_progress",
    "build_confusing_question_items",
    "build_example_question_items",
    "build_kana_question_items",
    "build_multiple_choice",
    "build_particle_meaning_choice",
    "build_particle_question_items",
    "build_romaji_question_items",
    "build_word_meaning_choice",
    "build_word_meaning_question_items",
    "choice_at_number",
    "collect_confusing_items",
    "collect_example_items",
    "collect_word_meaning_items",
    "find_entry_by_romaji",
    "is_correct_romaji",
    "kana_choice_matches",
    "kana_level_mode",
    "normalize_romaji",
    "prepare_choice_session",
    "prepare_confusing_character_session",
    "prepare_example_romaji_session",
    "prepare_matching_session",
    "prepare_particle_meaning_session",
    "prepare_romaji_game_session",
    "prepare_romaji_practice_session",
    "prepare_word_meaning_game_session",
    "prepare_wrong_answer_review_session",
    "random_prompt",
]
