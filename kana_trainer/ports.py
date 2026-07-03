# 가나 학습 애플리케이션이 사용하는 저장소 포트 계약을 정의한다.
from __future__ import annotations

from typing import Protocol

from .domain import ConfusingItem, ExampleItem, KanaEntry, ParticleItem, StudyHistorySummary, WordMeaningItem


class KanaContentRepository(Protocol):
    def kana_entries(self, script: str, *, level: int | None = None) -> tuple[KanaEntry, ...]:
        ...

    def kana_level_label(self, level: int) -> str:
        ...

    def matching_pairs(self, *, level: int | None = None) -> dict[str, tuple[str, str]]:
        ...

    def confusing_pairs(self, script: str) -> tuple[tuple[str, str, str], ...]:
        ...

    def reading_examples(self, script: str) -> tuple[tuple[str, str, str, str], ...]:
        ...

    def sokuon_examples(self, script: str) -> tuple[tuple[str, str, str, str], ...]:
        ...

    def word_meaning_examples(self, script: str) -> tuple[WordMeaningItem, ...]:
        ...

    def particles(self) -> tuple[ParticleItem, ...]:
        ...

    def beginner_patterns(self) -> tuple[str, ...]:
        ...


class WrongAnswerRepository(Protocol):
    def load(self) -> dict[str, dict[str, object]]:
        ...

    def record(self, symbol: str, romaji: str, answer: str) -> None:
        ...

    def clear(self) -> None:
        ...

    def as_entries(self) -> tuple[KanaEntry, ...]:
        ...


class StudyHistoryRepository(Protocol):
    def load(self) -> list[dict[str, object]]:
        ...

    def record_session(
        self,
        title: str,
        mode: str,
        *,
        correct: int,
        total: int,
        created_at: str | None = None,
    ) -> None:
        ...

    def summary(self, *, recent_limit: int = 5) -> StudyHistorySummary:
        ...

    def summary_lines(self) -> tuple[str, ...]:
        ...

    def unlocked_kana_level(self, script: str) -> int:
        ...
