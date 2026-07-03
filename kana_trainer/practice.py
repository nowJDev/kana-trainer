# 퀴즈 세션 시작에 필요한 문제 묶음을 준비한다.
from __future__ import annotations

from dataclasses import dataclass

from .application import (
    build_confusing_question_items,
    build_example_question_items,
    build_kana_question_items,
    build_particle_question_items,
    build_romaji_question_items,
    build_word_meaning_question_items,
    collect_confusing_items,
    collect_example_items,
)
from .domain import ConfusingItem, ExampleItem, KANA_GAME_LIVES, KanaEntry, ParticleItem, WordMeaningItem
from .navigation import DEFAULT_QUESTION_COUNT, KANA_QUESTION_COUNT
from .ports import KanaContentRepository


@dataclass(frozen=True)
class PreparedQuizSession:
    title: str
    mode: str
    entries: tuple[KanaEntry, ...]
    count: int
    question_entries: tuple[KanaEntry, ...] = ()
    word_meaning_items: tuple[WordMeaningItem, ...] = ()
    particle_items: tuple[ParticleItem, ...] = ()
    example_items: tuple[ExampleItem, ...] = ()
    confusing_items: tuple[ConfusingItem, ...] = ()
    lives: int | None = None


def prepare_romaji_practice_session(
    title: str,
    entries: tuple[KanaEntry, ...],
    *,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "romaji",
) -> PreparedQuizSession:
    questions = tuple(build_kana_question_items(entries, count=count))
    return PreparedQuizSession(
        title=title,
        mode=mode,
        entries=entries,
        count=count,
        question_entries=questions,
    )


def prepare_romaji_game_session(
    title: str,
    entries: tuple[KanaEntry, ...],
    *,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "romaji",
) -> PreparedQuizSession:
    question_count = min(count, len(entries))
    questions = tuple(build_kana_question_items(entries, count=question_count))
    return PreparedQuizSession(
        title=title,
        mode=mode,
        entries=entries,
        count=question_count,
        question_entries=questions,
        lives=KANA_GAME_LIVES,
    )


def prepare_choice_session(
    title: str,
    entries: tuple[KanaEntry, ...],
    *,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "choice",
) -> PreparedQuizSession:
    questions = tuple(build_romaji_question_items(entries, count=count))
    return PreparedQuizSession(
        title=title,
        mode=mode,
        entries=entries,
        count=count,
        question_entries=questions,
    )


def prepare_word_meaning_game_session(
    title: str,
    items: tuple[WordMeaningItem, ...],
    *,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "word",
) -> PreparedQuizSession:
    questions = tuple(build_word_meaning_question_items(items, count=count))
    return PreparedQuizSession(
        title=title,
        mode=mode,
        entries=(),
        count=len(questions),
        word_meaning_items=questions,
        lives=KANA_GAME_LIVES,
    )


def prepare_matching_session(
    content: KanaContentRepository,
    *,
    level: int | None = None,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "matching",
) -> PreparedQuizSession:
    pairs = content.matching_pairs(level=level)
    entries = tuple((item[0], romaji) for romaji, item in pairs.items())
    questions = tuple(build_romaji_question_items(entries, count=count))
    title = "히라가나-가타카나 매칭"
    if level is not None:
        title = f"{title} Lv.{level} {content.kana_level_label(level)}"
    return PreparedQuizSession(
        title=title,
        mode=mode,
        entries=entries,
        count=count,
        question_entries=questions,
    )


def prepare_particle_meaning_session(
    content: KanaContentRepository,
    *,
    count: int = DEFAULT_QUESTION_COUNT,
) -> PreparedQuizSession:
    particles = content.particles()
    entries = tuple((str(item["particle"]), str(item["meaning"])) for item in particles)
    questions = tuple(build_particle_question_items(particles, count=count))
    return PreparedQuizSession(
        title="조사 뜻 맞히기",
        mode="particle",
        entries=entries,
        count=count,
        particle_items=questions,
    )


def prepare_example_romaji_session(
    content: KanaContentRepository,
    *,
    count: int = DEFAULT_QUESTION_COUNT,
) -> PreparedQuizSession:
    questions = tuple(build_example_question_items(collect_example_items(content), count=count))
    entries = tuple((word, romaji) for _category, _script_label, word, romaji, _reading, _meaning in questions)
    return PreparedQuizSession(
        title="예문 로마자 입력",
        mode="example",
        entries=entries,
        count=count,
        example_items=questions,
    )


def prepare_confusing_character_session(
    content: KanaContentRepository,
    *,
    count: int = DEFAULT_QUESTION_COUNT,
) -> PreparedQuizSession:
    questions = tuple(build_confusing_question_items(collect_confusing_items(content), count=count))
    entries = tuple((symbol, romaji) for _script_label, symbol, romaji, _other_symbol, _other_romaji, _note in questions)
    return PreparedQuizSession(
        title="헷갈리는 문자 선택",
        mode="confusing",
        entries=entries,
        count=count,
        confusing_items=questions,
    )


def prepare_wrong_answer_review_session(entries: tuple[KanaEntry, ...]) -> PreparedQuizSession | None:
    if not entries:
        return None
    return prepare_romaji_practice_session(
        "오답 복습",
        entries,
        count=min(DEFAULT_QUESTION_COUNT, len(entries)),
    )
