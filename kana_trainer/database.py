# SQLite에 학습 콘텐츠와 모든 답안 및 기존 JSON 학습 기록을 보존한다.
from __future__ import annotations

import json
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from .content import StaticKanaContentRepository


def _script(symbol: str, mode: str = '', title: str = '') -> str:
    for script in ('hiragana', 'katakana'):
        if script in mode.split(':'):
            return script
    for script, label in (('hiragana', '히라가나'), ('katakana', '가타카나')):
        if label in title:
            return script
    if any('\u3041' <= char <= '\u309f' for char in symbol):
        return 'hiragana'
    if any('\u30a1' <= char <= '\u30ff' for char in symbol):
        return 'katakana'
    return ''


def _normalized_script(script: str) -> str:
    script = script.strip().lower()
    if script not in ('hiragana', 'katakana'):
        raise ValueError("script must be 'hiragana' or 'katakana'")
    return script


def _timestamp(value: str | None) -> str:
    if value is None:
        return datetime.now().isoformat(timespec='seconds')
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone().replace(tzinfo=None)
    return parsed.isoformat(timespec='seconds')


def _date_range(start, end):
    return (_timestamp(start) if start is not None else None,
            _timestamp(end) if end is not None else None)


def _in_range(created_at, start, end):
    return (start is None or created_at >= start) and (end is None or created_at < end)


class LearningDatabase:
    def __init__(self, path: Path, *, legacy_wrong_path: Path | None = None,
                 legacy_history_path: Path | None = None):
        self.path = Path(path)
        # 검증되지 않은 JSON이 있으면 스키마나 이관 완료 표시조차 쓰지 않는다.
        migrations = []
        done = set()
        if self.path.exists():
            with self.read_connection() as connection:
                if connection.execute("SELECT 1 FROM sqlite_master WHERE name='app_metadata'").fetchone():
                    done = {row[0] for row in connection.execute('SELECT key FROM app_metadata')}
        for kind, path in (('wrong', legacy_wrong_path), ('history', legacy_history_path)):
            key = f'legacy_{kind}_migrated'
            if path is None or key in done:
                continue
            path = Path(path)
            try:
                raw = path.read_bytes()
            except FileNotFoundError:
                continue
            data = json.loads(raw.decode('utf-8'))
            self._validate_legacy(kind, data)
            migrations.append((kind, key, path, raw, data))
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as connection:
            for statement in (
                "CREATE TABLE IF NOT EXISTS learning_items (item_id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('kana','word','particle','pattern')), script TEXT NOT NULL CHECK(script IN ('hiragana','katakana','')), text TEXT NOT NULL, romaji TEXT NOT NULL, reading TEXT NOT NULL, meaning TEXT NOT NULL, note TEXT NOT NULL, level INTEGER NOT NULL CHECK(level BETWEEN 0 AND 4), source TEXT NOT NULL, examples TEXT NOT NULL, payload TEXT NOT NULL)",
                'CREATE TABLE IF NOT EXISTS item_relations (relation_id INTEGER PRIMARY KEY, left_id TEXT NOT NULL REFERENCES learning_items(item_id), right_id TEXT NOT NULL REFERENCES learning_items(item_id), note TEXT NOT NULL, script TEXT NOT NULL, source TEXT NOT NULL)',
                'CREATE TABLE IF NOT EXISTS study_sessions (session_id INTEGER PRIMARY KEY, title TEXT NOT NULL, mode TEXT NOT NULL, script TEXT NOT NULL, correct INTEGER NOT NULL CHECK(correct>=0), questions INTEGER NOT NULL CHECK(questions>=0), created_at TEXT NOT NULL)',
                "CREATE TABLE IF NOT EXISTS answer_attempts (attempt_id INTEGER PRIMARY KEY, item_id TEXT REFERENCES learning_items(item_id), session_id INTEGER REFERENCES study_sessions(session_id), symbol TEXT NOT NULL, expected TEXT NOT NULL, answer TEXT NOT NULL, is_correct INTEGER NOT NULL CHECK(is_correct IN (0,1)), question_kind TEXT NOT NULL CHECK(question_kind IN ('reading','meaning','particle','unknown')), script TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL, created_at TEXT NOT NULL)",
                "CREATE TABLE IF NOT EXISTS legacy_wrong_answers (legacy_id INTEGER PRIMARY KEY, item_id TEXT REFERENCES learning_items(item_id), symbol TEXT NOT NULL, expected TEXT NOT NULL, count INTEGER NOT NULL CHECK(count>=0), last_answer TEXT NOT NULL, question_kind TEXT NOT NULL CHECK(question_kind IN ('reading','meaning','unknown')), script TEXT NOT NULL, source TEXT NOT NULL)",
                'CREATE TABLE IF NOT EXISTS app_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
            ):
                connection.execute(statement)
            if not connection.execute("SELECT 1 FROM app_metadata WHERE key='content_seeded'").fetchone():
                self._seed(connection)
                self._set_metadata(connection, 'content_seeded', '1')
            for kind, key, original, raw, data in migrations:
                # 별도 인스턴스가 먼저 이관했더라도 중복 누적하지 않는다.
                if connection.execute('SELECT 1 FROM app_metadata WHERE key=?', (key,)).fetchone():
                    continue
                backup = Path(str(original) + '.bak')
                suffix = 0
                while True:
                    try:
                        with backup.open('xb') as file:
                            file.write(raw)
                        break
                    except FileExistsError:
                        if backup.read_bytes() == raw:
                            break
                        suffix += 1
                        backup = Path(str(original) + f'.bak.{suffix}')
                if kind == 'wrong':
                    for symbol, entry in data.items():
                        expected = entry['romaji']
                        question_kind, item_id = self._resolve(connection, symbol, expected)
                        connection.execute('INSERT INTO legacy_wrong_answers(item_id,symbol,expected,count,last_answer,question_kind,script,source) VALUES(?,?,?,?,?,?,?,?)',
                                           (item_id, symbol, expected, entry['count'], entry['last_answer'], question_kind,
                                            _script(symbol), original.name))
                else:
                    for entry in data['sessions']:
                        connection.execute('INSERT INTO study_sessions(title,mode,script,correct,questions,created_at) VALUES(?,?,?,?,?,?)',
                                           (entry['title'], entry['mode'], _script('', entry['mode'], entry['title']),
                                            entry['correct'], entry['questions'], entry['created_at']))
                self._set_metadata(connection, key, '1')

    @staticmethod
    def _validate_legacy(kind, data):
        if not isinstance(data, dict):
            raise ValueError(f'Invalid legacy {kind} object')
        if kind == 'wrong':
            for symbol, entry in data.items():
                if (not isinstance(symbol, str) or not isinstance(entry, dict)
                        or not isinstance(entry.get('romaji'), str) or not isinstance(entry.get('last_answer'), str)
                        or type(entry.get('count')) is not int or entry['count'] < 0):
                    raise ValueError('Invalid legacy wrong answer')
        else:
            if not isinstance(data.get('sessions'), list):
                raise ValueError('Invalid legacy sessions')
            for entry in data['sessions']:
                if (not isinstance(entry, dict) or any(not isinstance(entry.get(key), str)
                        for key in ('title', 'mode', 'created_at'))
                        or any(type(entry.get(key)) is not int or entry[key] < 0 for key in ('correct', 'questions'))):
                    raise ValueError('Invalid legacy study session')
                _timestamp(entry['created_at'])

    @contextmanager
    def connection(self):
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        connection.execute('PRAGMA foreign_keys=ON')
        try:
            with connection:
                # DDL도 데이터와 함께 원자적으로 초기화한다.
                connection.execute('BEGIN IMMEDIATE')
                yield connection
        finally:
            connection.close()

    @contextmanager
    def read_connection(self):
        connection = sqlite3.connect(self.path.resolve().as_uri() + '?mode=ro', uri=True)
        connection.row_factory = sqlite3.Row
        connection.execute('PRAGMA foreign_keys=ON')
        connection.execute('PRAGMA query_only=ON')
        connection.execute('BEGIN')
        try:
            yield connection
        finally:
            connection.close()

    @staticmethod
    def _set_metadata(connection, key, value):
        connection.execute('INSERT INTO app_metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', (key, value))

    def _metadata(self, key):
        with self.read_connection() as connection:
            row = connection.execute('SELECT value FROM app_metadata WHERE key=?', (key,)).fetchone()
        return json.loads(row['value']) if row else None

    def _seed(self, connection):
        content = StaticKanaContentRepository()

        def insert(kind, script, text, romaji='', reading='', meaning='', note='', level=0, examples=(), payload=None):
            item_id = f'{kind}:{script}:{text}'
            connection.execute('INSERT INTO learning_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
                               (item_id, kind, script, text, romaji, reading, meaning, note, level, 'kana.py',
                                json.dumps(examples, ensure_ascii=False), json.dumps(payload or {}, ensure_ascii=False)))
            return item_id

        for script in ('hiragana', 'katakana'):
            basic = set(content.kana_entries(script, level=1))
            marks = set(content.kana_entries(script, level=2))
            for symbol, romaji in content.kana_entries(script):
                insert('kana', script, symbol, romaji=romaji, level=1 if (symbol, romaji) in basic else 2 if (symbol, romaji) in marks else 3)
            reading = {entry[0] for entry in content.reading_examples(script)}
            sokuon = {entry[0] for entry in content.sokuon_examples(script)}
            for text, romaji, pronunciation, meaning in content.word_meaning_examples(script):
                insert('word', script, text, romaji=romaji, reading=pronunciation, meaning=meaning, level=4,
                       payload={'reading_example': text in reading, 'sokuon_example': text in sokuon})
            for left, right, note in content.confusing_pairs(script):
                connection.execute('INSERT INTO item_relations(left_id,right_id,note,script,source) VALUES(?,?,?,?,?)',
                                   (f'kana:{script}:{left}', f'kana:{script}:{right}', note, script, 'kana.py'))
        for particle in content.particles():
            insert('particle', '', particle['particle'], romaji=particle['reading'], reading=particle['reading'],
                   meaning=particle['meaning'], note=particle['note'], examples=particle['examples'])
        for text in content.beginner_patterns():
            insert('pattern', '', text)
        self._set_metadata(connection, 'level_labels', json.dumps({level: content.kana_level_label(level) for level in (1, 2, 3, 4)}, ensure_ascii=False))

    @staticmethod
    def _resolve(connection, symbol, expected, question_kind=None):
        rows = connection.execute('SELECT item_id,kind,romaji,meaning FROM learning_items WHERE text=? ORDER BY rowid', (symbol,)).fetchall()
        if question_kind == 'particle':
            return 'particle', next((row['item_id'] for row in rows if row['kind'] == 'particle' and expected in (row['romaji'], row['meaning'])), None)
        if question_kind in (None, 'meaning'):
            for row in rows:
                if row['meaning'] and row['meaning'] == expected:
                    return 'meaning', row['item_id']
        if question_kind in (None, 'reading'):
            for row in rows:
                if row['romaji'] == expected:
                    return 'reading', row['item_id']
        if question_kind is not None:
            return question_kind, None
        # 예전 API의 사용자 추가 로마자 항목은 보존하되 한글 뜻은 읽기 복습에 섞지 않는다.
        return ('reading' if not rows and re.fullmatch(r'[A-Za-z]+', expected) else 'unknown'), None

    def items(self, *, kind=None, script=None, text=None):
        clauses, values = [], []
        if kind is not None:
            if kind not in ('kana', 'word', 'particle', 'pattern'):
                raise ValueError('Invalid item kind')
            clauses.append('kind=?')
            values.append(kind)
        if script is not None:
            clauses.append('script=?')
            values.append(_normalized_script(script))
        if text is not None:
            clauses.append('(text=? OR romaji=?)')
            values.extend((text, text))
        sql = 'SELECT * FROM learning_items' + (' WHERE ' + ' AND '.join(clauses) if clauses else '') + ' ORDER BY rowid'
        with self.read_connection() as connection:
            result = [dict(row) for row in connection.execute(sql, values)]
        for row in result:
            row['examples'] = json.loads(row['examples'])
            row['payload'] = json.loads(row['payload'])
        return result

    def relations(self):
        with self.read_connection() as connection:
            return [dict(row) for row in connection.execute('SELECT l.text AS left_text,r.text AS right_text,p.note,p.script,p.source FROM item_relations p JOIN learning_items l ON l.item_id=p.left_id JOIN learning_items r ON r.item_id=p.right_id ORDER BY p.relation_id')]

    def sessions(self, *, script=None, start=None, end=None):
        script = _normalized_script(script) if script is not None else None
        start, end = _date_range(start, end)
        with self.read_connection() as connection:
            rows = connection.execute('SELECT * FROM study_sessions ORDER BY session_id').fetchall()
        return [{key: row[key] for key in ('title', 'mode', 'correct', 'questions', 'created_at')}
                for row in rows if (script is None or row['script'] == script)
                and _in_range(_timestamp(row['created_at']), start, end)]

    def attempts(self, *, script=None, start=None, end=None):
        script = _normalized_script(script) if script is not None else None
        start, end = _date_range(start, end)
        with self.read_connection() as connection:
            rows = connection.execute('SELECT * FROM answer_attempts ORDER BY attempt_id').fetchall()
        return [dict(row) for row in rows if (script is None or row['script'] == script)
                and _in_range(_timestamp(row['created_at']), start, end)]

    def record_attempt(self, symbol, expected, answer, *, is_correct, question_kind='reading', mode='',
                       created_at=None, session_id=None):
        if type(is_correct) is not bool:
            raise ValueError('is_correct must be a bool')
        if question_kind not in ('reading', 'meaning', 'particle', 'unknown'):
            raise ValueError('Invalid question kind')
        created_at = _timestamp(created_at)
        with self.connection() as connection:
            _, item_id = self._resolve(connection, symbol, expected, question_kind)
            cursor = connection.execute('INSERT INTO answer_attempts(item_id,session_id,symbol,expected,answer,is_correct,question_kind,script,mode,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
                                        (item_id, session_id, symbol, expected, answer, int(is_correct), question_kind,
                                         _script(symbol, mode), mode, created_at))
            return cursor.lastrowid

    def wrong_answers(self, *, script=None, kind=None, start=None, end=None, limit=10):
        script = _normalized_script(script) if script is not None else None
        if kind is not None and kind not in ('reading', 'meaning', 'unknown', 'kana', 'word', 'particle', 'pattern'):
            raise ValueError('Invalid wrong answer kind')
        if limit is not None and (type(limit) is not int or limit < 0):
            raise ValueError('limit must be a nonnegative integer')
        start, end = _date_range(start, end)
        grouped = {}
        with self.read_connection() as connection:
            cutoff = connection.execute("SELECT value FROM app_metadata WHERE key='wrong_cleared_attempt_id'").fetchone()
            cutoff = int(cutoff[0]) if cutoff else 0
            rows = []
            if start is None and end is None:
                rows.extend((dict(row), True) for row in connection.execute('SELECT w.*,i.kind AS item_kind FROM legacy_wrong_answers w LEFT JOIN learning_items i ON i.item_id=w.item_id ORDER BY legacy_id'))
            rows.extend((dict(row), False) for row in connection.execute('SELECT a.*,i.kind AS item_kind FROM answer_attempts a LEFT JOIN learning_items i ON i.item_id=a.item_id WHERE a.is_correct=0 AND a.attempt_id>? ORDER BY a.attempt_id', (cutoff,)))
        for row, legacy in rows:
            if (script is not None and row['script'] != script) or (kind is not None and kind not in (row['question_kind'], row['item_kind'])):
                continue
            if not legacy and not _in_range(_timestamp(row['created_at']), start, end):
                continue
            key = (row['symbol'], row['expected'], row['question_kind'])
            current = grouped.setdefault(key, {'symbol': row['symbol'], 'expected': row['expected'],
                                               'question_kind': row['question_kind'], 'count': 0,
                                               'last_answer': '', 'legacy_count': 0})
            count = row['count'] if legacy else 1
            current['count'] += count
            current['legacy_count'] += count if legacy else 0
            current['last_answer'] = row['last_answer'] if legacy else row['answer']
        result = sorted((row for row in grouped.values() if row['count']), key=lambda row: -row['count'])
        return result if limit is None else result[:limit]


class SQLiteKanaContentRepository:
    def __init__(self, database: LearningDatabase):
        self.database = database

    def kana_entries(self, script, *, level=None):
        level = 3 if level is None else level
        if level not in (1, 2, 3):
            raise ValueError('level must be 1, 2, or 3; level 4 is a word meaning stage')
        return tuple((row['text'], row['romaji']) for row in self.database.items(kind='kana', script=script) if row['level'] <= level)

    def kana_level_label(self, level):
        labels = self.database._metadata('level_labels')
        if str(level) not in labels:
            raise ValueError('level must be 1, 2, 3, or 4')
        return labels[str(level)]

    def matching_pairs(self, *, level=None):
        katakana = {romaji: text for text, romaji in self.kana_entries('katakana', level=level)}
        return {romaji: (text, katakana[romaji]) for text, romaji in self.kana_entries('hiragana', level=level) if romaji in katakana}

    def confusing_pairs(self, script):
        script = _normalized_script(script)
        return tuple((row['left_text'], row['right_text'], row['note']) for row in self.database.relations() if row['script'] == script)

    def reading_examples(self, script):
        return tuple((row['text'], row['romaji'], row['reading'], row['meaning']) for row in self.database.items(kind='word', script=script) if row['payload']['reading_example'])

    def sokuon_examples(self, script):
        return tuple((row['text'], row['romaji'], row['reading'], row['meaning']) for row in self.database.items(kind='word', script=script) if row['payload']['sokuon_example'])

    def word_meaning_examples(self, script):
        return tuple((row['text'], row['romaji'], row['reading'], row['meaning']) for row in self.database.items(kind='word', script=script))

    def particles(self):
        return tuple({'particle': row['text'], 'reading': row['reading'], 'meaning': row['meaning'],
                      'note': row['note'], 'examples': tuple(row['examples'])} for row in self.database.items(kind='particle'))

    def beginner_patterns(self):
        return tuple(row['text'] for row in self.database.items(kind='pattern'))


class SQLiteWrongAnswerStore:
    def __init__(self, database: LearningDatabase):
        self.database = database

    def load(self):
        result = {}
        with self.database.read_connection() as connection:
            rows = connection.execute("SELECT symbol,expected,count,last_answer,0 AS origin,legacy_id AS id FROM legacy_wrong_answers WHERE count>0 UNION ALL SELECT symbol,expected,1,answer,1,attempt_id FROM answer_attempts WHERE is_correct=0 AND attempt_id>COALESCE((SELECT CAST(value AS INTEGER) FROM app_metadata WHERE key='wrong_cleared_attempt_id'),0) ORDER BY origin,id")
            for row in rows:
                count = result.get(row['symbol'], {}).get('count', 0) + row['count']
                result[row['symbol']] = {'romaji': row['expected'], 'count': count, 'last_answer': row['last_answer']}
        return result

    def record(self, symbol, romaji, answer):
        with self.database.read_connection() as connection:
            kind, _ = self.database._resolve(connection, symbol, romaji)
        self.database.record_attempt(symbol, romaji, answer, is_correct=False, question_kind=kind)

    def clear(self):
        with self.database.connection() as connection:
            cutoff = connection.execute('SELECT COALESCE(MAX(attempt_id),0) FROM answer_attempts').fetchone()[0]
            self.database._set_metadata(connection, 'wrong_cleared_attempt_id', str(cutoff))
            connection.execute('DELETE FROM legacy_wrong_answers')

    def as_entries(self):
        # 기존 오답 파일의 삽입 순서를 유지해 복습 순서를 바꾸지 않는다.
        rows = self.database.wrong_answers(kind='reading', limit=None)
        by_key = {(row['symbol'], row['expected']): row for row in rows}
        with self.database.read_connection() as connection:
            ordered = list(connection.execute('SELECT symbol,expected FROM legacy_wrong_answers ORDER BY legacy_id'))
            ordered.extend(connection.execute("SELECT symbol,expected FROM answer_attempts WHERE is_correct=0 AND attempt_id>COALESCE((SELECT CAST(value AS INTEGER) FROM app_metadata WHERE key='wrong_cleared_attempt_id'),0) ORDER BY attempt_id"))
            return tuple(dict.fromkeys((row['symbol'], row['expected']) for row in ordered
                                       if (row['symbol'], row['expected']) in by_key
                                       and self.database._resolve(connection, row['symbol'], row['expected'])[0] == 'reading'))


class SQLiteStudyHistoryStore:
    def __init__(self, database: LearningDatabase):
        self.database = database
        self._pending_attempts = []

    def load(self):
        return self.database.sessions()

    def begin_session(self):
        self._pending_attempts.clear()

    def record_attempt(self, symbol, expected, answer, *, is_correct, question_kind='reading', mode='',
                       created_at=None, session_id=None):
        attempt_id = self.database.record_attempt(symbol, expected, answer, is_correct=is_correct,
                                                  question_kind=question_kind, mode=mode,
                                                  created_at=created_at, session_id=session_id)
        if session_id is None:
            self._pending_attempts.append(attempt_id)
        return attempt_id

    def record_session(self, title, mode, *, correct, total, created_at=None):
        with self.database.connection() as connection:
            cursor = connection.execute('INSERT INTO study_sessions(title,mode,script,correct,questions,created_at) VALUES(?,?,?,?,?,?)',
                                        (title, mode, _script('', mode, title), max(0, int(correct)), max(0, int(total)), _timestamp(created_at)))
            connection.executemany('UPDATE answer_attempts SET session_id=? WHERE attempt_id=? AND session_id IS NULL',
                                   ((cursor.lastrowid, attempt_id) for attempt_id in self._pending_attempts))
        self._pending_attempts.clear()
