# CLI와 GUI가 공유하는 메뉴와 출제 수 모델을 정의한다.
from __future__ import annotations

DEFAULT_QUESTION_COUNT = 10
KANA_QUESTION_COUNT = 20
MenuOption = tuple[str, str]
MAIN_MENU_OPTIONS: tuple[MenuOption, ...] = (
    ("1", "히라가나 보고 로마자 입력"),
    ("2", "가타카나 보고 로마자 입력"),
    ("3", "히라가나-가타카나 매칭"),
    ("4", "로마자 보고 히라가나 선택"),
    ("5", "조사 뜻 맞히기"),
    ("6", "헷갈리는 문자 선택"),
    ("7", "오답 복습"),
    ("8", "오답 기록 보기"),
    ("9", "학습 기록 보기"),
    ("10", "일본어.md 참고 자료 보기"),
    ("11", "학습 질문"),
    ("0", "종료"),
)


def max_selectable_kana_level(*, quiz_kind: str, max_kana_level: int) -> int:
    if quiz_kind == "romaji":
        return max_kana_level
    return 3


def clamp_unlocked_level(unlocked_level: int, max_selectable_level: int) -> int:
    return min(unlocked_level, max_selectable_level)
