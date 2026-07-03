# 정적 가나 학습 콘텐츠를 포트 계약에 맞게 제공한다.
from __future__ import annotations

from .domain import KanaEntry, ParticleItem, WordMeaningItem
from .kana import (
    get_beginner_patterns,
    get_confusing_pairs,
    get_kana,
    get_kana_level_label,
    get_particles,
    get_reading_examples,
    get_sokuon_examples,
    get_word_meaning_examples,
    pair_by_romaji,
)


class StaticKanaContentRepository:
    def kana_entries(self, script: str, *, level: int | None = None) -> tuple[KanaEntry, ...]:
        return get_kana(script, level=level)

    def kana_level_label(self, level: int) -> str:
        return get_kana_level_label(level)

    def matching_pairs(self, *, level: int | None = None) -> dict[str, tuple[str, str]]:
        return pair_by_romaji(level=level)

    def confusing_pairs(self, script: str) -> tuple[tuple[str, str, str], ...]:
        return get_confusing_pairs(script)

    def reading_examples(self, script: str) -> tuple[tuple[str, str, str, str], ...]:
        return get_reading_examples(script)

    def sokuon_examples(self, script: str) -> tuple[tuple[str, str, str, str], ...]:
        return get_sokuon_examples(script)

    def word_meaning_examples(self, script: str) -> tuple[WordMeaningItem, ...]:
        return get_word_meaning_examples(script)

    def particles(self) -> tuple[ParticleItem, ...]:
        return get_particles()

    def beginner_patterns(self) -> tuple[str, ...]:
        return get_beginner_patterns()
