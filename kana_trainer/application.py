# 가나 학습 유스케이스와 문제 생성 흐름을 조율한다.
from __future__ import annotations

import random
from typing import Iterable, Sequence, TypeVar

from .domain import (
    ConfusingItem,
    ExampleItem,
    KanaEntry,
    ParticleItem,
    ParticleMeaningChoice,
    Prompt,
    WordMeaningItem,
)
from .ports import KanaContentRepository

T = TypeVar("T")


def choice_at_number(value: str, choices: Sequence[T]) -> T | None:
    if not value.isdigit():
        return None
    index = int(value) - 1
    if index < 0 or index >= len(choices):
        return None
    return choices[index]


def kana_choice_matches(
    value: str,
    choices: Sequence[KanaEntry],
    *,
    expected_romaji: str,
    expected_symbol: str = "",
    compare_symbol: bool = False,
) -> bool:
    picked = choice_at_number(value, choices)
    if picked is None:
        return False
    picked_symbol, picked_romaji = picked
    if compare_symbol:
        return picked_symbol == expected_symbol
    return picked_romaji == expected_romaji


def build_multiple_choice(
    expected_romaji: str,
    entries: Iterable[KanaEntry],
    *,
    rng_seed: int | None = None,
) -> list[KanaEntry]:
    pool = list(entries)
    if len(pool) < 4:
        raise ValueError("at least four kana entries are required")

    answer_candidates = [entry for entry in pool if entry[1] == expected_romaji]
    if not answer_candidates:
        raise ValueError(f"unknown romaji: {expected_romaji}")

    rng = random.Random(rng_seed)
    answer = answer_candidates[0]
    distractors = [entry for entry in pool if entry != answer]
    choices = [answer, *rng.sample(distractors, 3)]
    rng.shuffle(choices)
    return choices


def build_kana_question_items(
    entries: Iterable[KanaEntry],
    *,
    count: int,
    rng_seed: int | None = None,
) -> list[KanaEntry]:
    pool = list(entries)
    if count < 0:
        raise ValueError("question count must be zero or greater")
    if count <= len(pool):
        return random.Random(rng_seed).sample(pool, count)

    rng = random.Random(rng_seed)
    questions = pool[:]
    rng.shuffle(questions)
    questions.extend(rng.choice(pool) for _index in range(count - len(pool)))
    return questions


def build_romaji_question_items(
    entries: Iterable[KanaEntry],
    *,
    count: int,
    rng_seed: int | None = None,
) -> list[KanaEntry]:
    by_romaji: dict[str, KanaEntry] = {}
    for entry in entries:
        by_romaji.setdefault(entry[1], entry)
    return build_kana_question_items(by_romaji.values(), count=count, rng_seed=rng_seed)


def build_particle_meaning_choice(
    expected_meaning: str,
    particles: Iterable[dict[str, object]],
    *,
    rng_seed: int | None = None,
) -> list[ParticleMeaningChoice]:
    pool = [(str(item["particle"]), str(item["meaning"])) for item in particles]
    if len(pool) < 4:
        raise ValueError("at least four particles are required")

    answer_candidates = [entry for entry in pool if entry[1] == expected_meaning]
    if not answer_candidates:
        raise ValueError(f"unknown particle meaning: {expected_meaning}")

    rng = random.Random(rng_seed)
    answer = answer_candidates[0]
    distractors = [entry for entry in pool if entry != answer]
    choices = [answer, *rng.sample(distractors, 3)]
    rng.shuffle(choices)
    return choices


def build_particle_question_items(
    particles: Iterable[ParticleItem],
    *,
    count: int,
    rng_seed: int | None = None,
) -> list[ParticleItem]:
    pool = list(particles)
    if count < 0:
        raise ValueError("question count must be zero or greater")
    if count <= len(pool):
        return random.Random(rng_seed).sample(pool, count)

    rng = random.Random(rng_seed)
    questions = pool[:]
    rng.shuffle(questions)
    questions.extend(rng.choice(pool) for _index in range(count - len(pool)))
    return questions


def collect_word_meaning_items(script: str, content: KanaContentRepository) -> tuple[WordMeaningItem, ...]:
    normalized = script.strip().lower()
    if normalized not in ("hiragana", "katakana"):
        raise ValueError("script must be 'hiragana' or 'katakana'")
    return content.word_meaning_examples(normalized)


def build_word_meaning_choice(
    expected_meaning: str,
    items: Iterable[WordMeaningItem],
    *,
    rng_seed: int | None = None,
) -> list[str]:
    meanings = [meaning for _word, _romaji, _reading, meaning in items]
    if len(set(meanings)) < 4:
        raise ValueError("at least four unique meanings are required")
    if expected_meaning not in meanings:
        raise ValueError(f"unknown word meaning: {expected_meaning}")

    rng = random.Random(rng_seed)
    distractors = [meaning for meaning in dict.fromkeys(meanings) if meaning != expected_meaning]
    choices = [expected_meaning, *rng.sample(distractors, 3)]
    rng.shuffle(choices)
    return choices


def build_word_meaning_question_items(
    items: Iterable[WordMeaningItem],
    *,
    count: int,
    rng_seed: int | None = None,
) -> list[WordMeaningItem]:
    pool = list(items)
    if count < 0:
        raise ValueError("question count must be zero or greater")
    return random.Random(rng_seed).sample(pool, min(count, len(pool)))


def collect_example_items(content: KanaContentRepository) -> tuple[ExampleItem, ...]:
    examples: list[ExampleItem] = []
    for script, script_label in (("hiragana", "히라가나"), ("katakana", "가타카나")):
        examples.extend(
            ("읽기", script_label, word, romaji, reading, meaning)
            for word, romaji, reading, meaning in content.reading_examples(script)
        )
        examples.extend(
            ("촉음", script_label, word, romaji, reading, meaning)
            for word, romaji, reading, meaning in content.sokuon_examples(script)
        )
    return tuple(examples)


def build_example_question_items(
    examples: Iterable[ExampleItem],
    *,
    count: int,
    rng_seed: int | None = None,
) -> list[ExampleItem]:
    pool = list(examples)
    if count < 0:
        raise ValueError("question count must be zero or greater")
    if count <= len(pool):
        return random.Random(rng_seed).sample(pool, count)

    rng = random.Random(rng_seed)
    questions = pool[:]
    rng.shuffle(questions)
    questions.extend(rng.choice(pool) for _index in range(count - len(pool)))
    return questions


def collect_confusing_items(content: KanaContentRepository) -> tuple[ConfusingItem, ...]:
    items: list[ConfusingItem] = []
    for script, script_label in (("hiragana", "히라가나"), ("katakana", "가타카나")):
        romaji_by_symbol = dict(content.kana_entries(script))
        for left, right, note in content.confusing_pairs(script):
            left_romaji = romaji_by_symbol[left]
            right_romaji = romaji_by_symbol[right]
            items.append((script_label, left, left_romaji, right, right_romaji, note))
            items.append((script_label, right, right_romaji, left, left_romaji, note))
    return tuple(items)


def build_confusing_question_items(
    items: Iterable[ConfusingItem],
    *,
    count: int,
    rng_seed: int | None = None,
) -> list[ConfusingItem]:
    pool = list(items)
    if count < 0:
        raise ValueError("question count must be zero or greater")
    if count <= len(pool):
        return random.Random(rng_seed).sample(pool, count)

    rng = random.Random(rng_seed)
    questions = pool[:]
    rng.shuffle(questions)
    questions.extend(rng.choice(pool) for _index in range(count - len(pool)))
    return questions


def find_entry_by_romaji(expected_romaji: str, entries: Iterable[KanaEntry]) -> KanaEntry:
    for entry in entries:
        if entry[1] == expected_romaji:
            return entry
    raise ValueError(f"unknown romaji: {expected_romaji}")


def random_prompt(entries: Iterable[KanaEntry]) -> Prompt:
    symbol, romaji = random.choice(list(entries))
    return Prompt(symbol=symbol, romaji=romaji)
