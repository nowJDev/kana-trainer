# 앱 실행에 필요한 저장소와 사용자 데이터 경로를 조립한다.
from __future__ import annotations

import os
from pathlib import Path

from .content import StaticKanaContentRepository
from .settings import SettingsStore
from .storage import StudyHistoryStore, WrongAnswerStore


def default_wrong_answer_path() -> Path:
    configured = os.environ.get("KANA_TRAINER_WRONG_PATH")
    if configured:
        return Path(configured).expanduser()
    return Path.home() / ".kana-trainer" / "wrong-answers.json"


def default_history_path() -> Path:
    configured = os.environ.get("KANA_TRAINER_HISTORY_PATH")
    if configured:
        return Path(configured).expanduser()
    return Path.home() / ".kana-trainer" / "study-history.json"


def default_settings_path() -> Path:
    return Path.home() / ".kana-trainer" / "settings.json"


def create_wrong_answer_store() -> WrongAnswerStore:
    return WrongAnswerStore(default_wrong_answer_path())


def create_study_history_store() -> StudyHistoryStore:
    return StudyHistoryStore(default_history_path())


def create_settings_store() -> SettingsStore:
    return SettingsStore(default_settings_path())


def create_kana_content_repository() -> StaticKanaContentRepository:
    return StaticKanaContentRepository()
