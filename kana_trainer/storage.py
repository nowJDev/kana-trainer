# JSON 파일 기반 가나 학습 저장소 어댑터를 구현한다.
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from .domain import (
    StudyHistorySummary,
    StudySessionRecord,
    study_history_summary_lines,
    summarize_study_records,
    unlocked_kana_level_from_records,
)
from .kana import KanaEntry


class WrongAnswerStore:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> dict[str, dict[str, object]]:
        if not self.path.exists():
            return {}
        with self.path.open("r", encoding="utf-8") as file:
            data = json.load(file)
        if not isinstance(data, dict):
            return {}
        return data

    def record(self, symbol: str, romaji: str, answer: str) -> None:
        data = self.load()
        current = data.get(symbol, {})
        count = int(current.get("count", 0)) + 1
        data[symbol] = {
            "romaji": romaji,
            "count": count,
            "last_answer": answer,
        }
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("w", encoding="utf-8") as file:
            json.dump(data, file, ensure_ascii=False, indent=2)

    def clear(self) -> None:
        if self.path.exists():
            self.path.unlink()

    def as_entries(self) -> tuple[KanaEntry, ...]:
        data = self.load()
        return tuple((symbol, str(item["romaji"])) for symbol, item in data.items())


class StudyHistoryStore:
    def __init__(self, path: Path):
        self.path = path

    def load(self) -> list[dict[str, object]]:
        if not self.path.exists():
            return []
        try:
            with self.path.open("r", encoding="utf-8") as file:
                data = json.load(file)
        except (OSError, json.JSONDecodeError):
            return []
        if not isinstance(data, dict):
            return []
        sessions = data.get("sessions", [])
        if not isinstance(sessions, list):
            return []
        return [item for item in sessions if isinstance(item, dict)]

    def record_session(
        self,
        title: str,
        mode: str,
        *,
        correct: int,
        total: int,
        created_at: str | None = None,
    ) -> None:
        sessions = self.load()
        sessions.append(
            {
                "title": title,
                "mode": mode,
                "correct": max(0, int(correct)),
                "questions": max(0, int(total)),
                "created_at": created_at or datetime.now().isoformat(timespec="seconds"),
            }
        )
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("w", encoding="utf-8") as file:
            json.dump({"sessions": sessions}, file, ensure_ascii=False, indent=2)

    def summary(self, *, recent_limit: int = 5) -> StudyHistorySummary:
        return summarize_study_records(self._records(), recent_limit=recent_limit)

    def summary_lines(self) -> tuple[str, ...]:
        return study_history_summary_lines(self.summary())

    def unlocked_kana_level(self, script: str) -> int:
        return unlocked_kana_level_from_records(self._records(), script)

    def _records(self) -> tuple[StudySessionRecord, ...]:
        return tuple(self._record_from_item(item) for item in self.load())

    def _record_from_item(self, item: dict[str, object]) -> StudySessionRecord:
        return StudySessionRecord(
            title=str(item.get("title", "알 수 없는 학습")),
            mode=str(item.get("mode", "")),
            correct=self._safe_int(item.get("correct")),
            questions=self._safe_int(item.get("questions")),
            created_at=str(item.get("created_at", "")),
        )

    def _safe_int(self, value: object) -> int:
        try:
            return max(0, int(value))
        except (TypeError, ValueError):
            return 0
