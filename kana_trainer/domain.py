# 가나 학습의 순수 규칙과 상태 모델을 정의한다.
from __future__ import annotations

from dataclasses import dataclass

KanaEntry = tuple[str, str]
ConfusingItem = tuple[str, str, str, str, str, str]
ExampleItem = tuple[str, str, str, str, str, str]
WordMeaningItem = tuple[str, str, str, str]
ParticleMeaningChoice = tuple[str, str]
ParticleItem = dict[str, object]
KANA_LEVEL_UNLOCK_ACCURACY = 80.0
MAX_KANA_LEVEL = 4
KANA_GAME_LIVES = 3

ROMAJI_ALIASES: dict[str, set[str]] = {
    "shi": {"shi", "si"},
    "chi": {"chi", "ti"},
    "tsu": {"tsu", "tu"},
    "fu": {"fu", "hu"},
    "wo": {"wo", "o"},
}


@dataclass(frozen=True)
class Prompt:
    symbol: str
    romaji: str


@dataclass(frozen=True)
class KanaGameState:
    total: int
    lives: int = KANA_GAME_LIVES
    correct: int = 0
    answered: int = 0
    streak: int = 0
    best_streak: int = 0

    @property
    def won(self) -> bool:
        return self.total > 0 and self.answered >= self.total and self.lives > 0

    @property
    def lost(self) -> bool:
        return self.lives <= 0

    @property
    def finished(self) -> bool:
        return self.won or self.lost


@dataclass(frozen=True)
class StudySessionRecord:
    title: str
    mode: str
    correct: int
    questions: int
    created_at: str

    @property
    def accuracy(self) -> float:
        if self.questions <= 0:
            return 0.0
        return round(self.correct / self.questions * 100, 1)


@dataclass(frozen=True)
class StudyTitleSummary:
    sessions: int
    correct: int
    questions: int

    @property
    def accuracy(self) -> float:
        if self.questions <= 0:
            return 0.0
        return round(self.correct / self.questions * 100, 1)


@dataclass(frozen=True)
class StudyHistorySummary:
    total_sessions: int
    total_correct: int
    total_questions: int
    by_title: dict[str, StudyTitleSummary]
    recent: tuple[StudySessionRecord, ...]

    @property
    def accuracy(self) -> float:
        if self.total_questions <= 0:
            return 0.0
        return round(self.total_correct / self.total_questions * 100, 1)


def normalize_romaji(value: str) -> str:
    return value.strip().lower()


def kana_level_mode(script: str, level: int, *, mode: str = "romaji") -> str:
    return f"{mode}:{script.strip().lower()}:level{level}"


def is_correct_romaji(answer: str, expected: str) -> bool:
    normalized_answer = normalize_romaji(answer)
    normalized_expected = normalize_romaji(expected)
    accepted = ROMAJI_ALIASES.get(normalized_expected, {normalized_expected})
    return normalized_answer in accepted


def advance_kana_game_state(state: KanaGameState, *, is_correct: bool) -> KanaGameState:
    answered = state.answered + 1
    if is_correct:
        streak = state.streak + 1
        return KanaGameState(
            total=state.total,
            lives=state.lives,
            correct=state.correct + 1,
            answered=answered,
            streak=streak,
            best_streak=max(state.best_streak, streak),
        )
    return KanaGameState(
        total=state.total,
        lives=max(0, state.lives - 1),
        correct=state.correct,
        answered=answered,
        streak=0,
        best_streak=state.best_streak,
    )


def summarize_study_records(
    records: tuple[StudySessionRecord, ...],
    *,
    recent_limit: int = 5,
) -> StudyHistorySummary:
    total_correct = sum(record.correct for record in records)
    total_questions = sum(record.questions for record in records)
    by_title_values: dict[str, StudyTitleSummary] = {}
    for record in records:
        current = by_title_values.get(record.title, StudyTitleSummary(sessions=0, correct=0, questions=0))
        by_title_values[record.title] = StudyTitleSummary(
            sessions=current.sessions + 1,
            correct=current.correct + record.correct,
            questions=current.questions + record.questions,
        )
    return StudyHistorySummary(
        total_sessions=len(records),
        total_correct=total_correct,
        total_questions=total_questions,
        by_title=by_title_values,
        recent=tuple(reversed(records[-recent_limit:])),
    )


def unlocked_kana_level_from_records(records: tuple[StudySessionRecord, ...], script: str) -> int:
    normalized_script = script.strip().lower()
    unlocked = 1
    for level in (1, 2, 3):
        required_mode = kana_level_mode(normalized_script, level)
        if any(record.mode == required_mode and record.accuracy >= KANA_LEVEL_UNLOCK_ACCURACY for record in records):
            unlocked = level + 1
    return unlocked


def study_history_summary_lines(summary: StudyHistorySummary) -> tuple[str, ...]:
    if summary.total_sessions == 0:
        return ("아직 학습 기록이 없습니다.",)

    lines = [
        "학습 기록",
        f"전체 정답률: {summary.total_correct}/{summary.total_questions} ({summary.accuracy:.1f}%)",
        f"총 학습 세션: {summary.total_sessions}회",
        "",
        "모드별 정답률",
    ]
    for title, item in sorted(summary.by_title.items()):
        lines.append(f"- {title}: {item.correct}/{item.questions} ({item.accuracy:.1f}%), {item.sessions}회")

    lines.extend(["", "최근 기록"])
    for record in summary.recent:
        lines.append(f"- {record.created_at} {record.title}: {record.correct}/{record.questions} ({record.accuracy:.1f}%)")
    return tuple(lines)
