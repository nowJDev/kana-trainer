# 앱 실행에 필요한 저장소와 사용자 데이터 경로를 조립한다.
from __future__ import annotations

import os
from pathlib import Path

from .chat import LearningChatService
from .database import LearningDatabase, SQLiteKanaContentRepository, SQLiteStudyHistoryStore, SQLiteWrongAnswerStore
from .settings import SettingsStore


def default_database_path() -> Path:
    configured = os.environ.get("KANA_TRAINER_DB_PATH")
    if configured:
        return Path(configured).expanduser()
    return Path.home() / ".kana-trainer" / "learning.db"


def create_learning_database() -> LearningDatabase:
    return LearningDatabase(default_database_path(), legacy_wrong_path=default_wrong_answer_path(),
                            legacy_history_path=default_history_path())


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


def create_wrong_answer_store(database: LearningDatabase | None = None) -> SQLiteWrongAnswerStore:
    return SQLiteWrongAnswerStore(database if database is not None else create_learning_database())


def create_study_history_store(database: LearningDatabase | None = None) -> SQLiteStudyHistoryStore:
    return SQLiteStudyHistoryStore(database if database is not None else create_learning_database())


def create_settings_store() -> SettingsStore:
    return SettingsStore(default_settings_path())


def create_kana_content_repository(database: LearningDatabase | None = None) -> SQLiteKanaContentRepository:
    return SQLiteKanaContentRepository(database if database is not None else create_learning_database())


def create_chat_service(database: LearningDatabase | None = None) -> LearningChatService:
    return LearningChatService(database if database is not None else create_learning_database())
