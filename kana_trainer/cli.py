# 터미널에서 가나 퀴즈 메뉴와 학습 세션을 실행한다.
from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

from .composition import (
    create_chat_service,
    create_learning_database,
    create_kana_content_repository,
    create_study_history_store,
    create_wrong_answer_store,
    default_history_path as composition_default_history_path,
    default_wrong_answer_path,
)
from .chat import ChatResponse, LearningChatService
from .application import (
    build_kana_question_items,
    build_multiple_choice,
    build_particle_meaning_choice,
    build_word_meaning_choice,
    collect_word_meaning_items,
    find_entry_by_romaji,
)
from .domain import (
    KANA_GAME_LIVES,
    MAX_KANA_LEVEL,
    kana_level_mode,
)
from .navigation import (
    DEFAULT_QUESTION_COUNT,
    KANA_QUESTION_COUNT,
    MAIN_MENU_OPTIONS,
    MenuOption,
    clamp_unlocked_level,
    max_selectable_kana_level,
)
from .ports import KanaContentRepository, StudyHistoryRepository, WrongAnswerRepository
from .practice import (
    prepare_choice_session,
    prepare_confusing_character_session,
    prepare_example_romaji_session,
    prepare_matching_session,
    prepare_particle_meaning_session,
    prepare_romaji_game_session,
    prepare_romaji_practice_session,
    prepare_word_meaning_game_session,
    prepare_wrong_answer_review_session,
)
from .presenter import QuizSession, submit_choice_answer, submit_romaji_answer, submit_word_meaning_answer
from .resources import read_resource_text
from .session import LearningSessionService
from .terminal import clear_screen, input_prompt, pause_if_interactive


def configure_stdio() -> None:
    for stream in (sys.stdin, sys.stdout):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")


def default_store_path() -> Path:
    return default_wrong_answer_path()


def default_history_path() -> Path:
    return composition_default_history_path()


def build_learning_service(
    store: WrongAnswerRepository | None = None,
    history_store: StudyHistoryRepository | None = None,
) -> LearningSessionService:
    return LearningSessionService(wrong_answers=store, study_history=history_store)


def build_content_repository(content: KanaContentRepository | None = None) -> KanaContentRepository:
    return content or create_kana_content_repository()


def run_romaji_quiz(
    title: str,
    entries: tuple[tuple[str, str], ...],
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "romaji",
) -> None:
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_romaji_practice_session(title, entries, count=count, mode=mode)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        question_entries=session.question_entries,
    )
    print(f"\n{title}")

    for index, (symbol, romaji) in enumerate(presenter_session.question_entries, start=1):
        presenter_session.index = index
        presenter_session.expected_symbol = symbol
        presenter_session.expected_romaji = romaji
        print(f"\n문제 {index}/{presenter_session.count}")
        answer = input(input_prompt(f"{symbol} 의 읽는 법은?"))
        result = submit_romaji_answer(presenter_session, answer)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="reading", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            print(f"연속 정답: {result.streak}")
        else:
            print(f"오답. 정답은 {result.correct_answer}.")

    print(
        f"\n결과: {presenter_session.correct}/{presenter_session.count} 정답, "
        f"최고 연속 정답 {presenter_session.best_streak}."
    )
    service.record_session(
        presenter_session.title,
        presenter_session.mode,
        correct=presenter_session.correct,
        total=presenter_session.count,
    )


def run_romaji_game(
    title: str,
    entries: tuple[tuple[str, str], ...],
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "romaji",
) -> None:
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_romaji_game_session(title, entries, count=count, mode=mode)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        question_entries=session.question_entries,
        lives=session.lives,
    )
    question_count = presenter_session.count
    print(f"\n{title}")
    print(f"목표: {question_count}문제 전부 돌파")
    print(f"목숨: {presenter_session.lives}/{KANA_GAME_LIVES}")

    for index, (symbol, romaji) in enumerate(session.question_entries, start=1):
        presenter_session.index = index
        presenter_session.expected_symbol = symbol
        presenter_session.expected_romaji = romaji
        print(f"\n문제 {index}/{question_count} | 목숨 {presenter_session.lives}/{KANA_GAME_LIVES}")
        answer = input(input_prompt(f"{symbol} 의 읽는 법은?"))
        result = submit_romaji_answer(presenter_session, answer)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="reading", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            print(f"연속 정답: {presenter_session.streak}")
        else:
            print(f"오답. 정답은 {result.correct_answer}.")
            print(f"남은 목숨: {presenter_session.lives}/{KANA_GAME_LIVES}")
        if result.finished:
            break

    if (presenter_session.lives or 0) > 0 and presenter_session.index >= question_count:
        print("\n게임 승리. 모든 문제를 끝까지 돌파했습니다.")
    elif (presenter_session.lives or 0) <= 0:
        print("\n게임 종료. 목숨이 모두 사라졌습니다.")
    print(f"결과: {presenter_session.correct}/{question_count} 정답, 최고 연속 정답 {presenter_session.best_streak}.")
    service.record_session(session.title, session.mode, correct=presenter_session.correct, total=question_count)


def run_choice_quiz(
    title: str,
    entries: tuple[tuple[str, str], ...],
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "choice",
) -> None:
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_choice_session(title, entries, count=count, mode=mode)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        question_entries=session.question_entries,
    )
    print(f"\n{title}")

    for index, (_symbol, romaji) in enumerate(presenter_session.question_entries, start=1):
        expected_symbol, _expected_romaji = find_entry_by_romaji(romaji, entries)
        choices = build_multiple_choice(romaji, entries)
        presenter_session.index = index
        presenter_session.expected_symbol = expected_symbol
        presenter_session.expected_romaji = romaji
        presenter_session.choices = choices
        print(f"\n문제 {index}/{presenter_session.count}: {romaji} 에 해당하는 문자는?")
        for choice_index, (symbol, _choice_romaji) in enumerate(choices, start=1):
            print(f"{choice_index}. {symbol}")

        answer = input("> ").strip()
        result = submit_choice_answer(presenter_session, answer)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="reading", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            continue
        print(f"오답. 정답은 {result.correct_answer}.")

    print(f"\n결과: {presenter_session.correct}/{presenter_session.count} 정답.")
    service.record_session(
        presenter_session.title,
        presenter_session.mode,
        correct=presenter_session.correct,
        total=presenter_session.count,
    )


def run_word_meaning_game(
    title: str,
    items: tuple[tuple[str, str, str, str], ...],
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    count: int = KANA_QUESTION_COUNT,
    mode: str = "word",
) -> None:
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_word_meaning_game_session(title, items, count=count, mode=mode)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        word_meaning_items=session.word_meaning_items,
        lives=session.lives,
    )
    questions = session.word_meaning_items
    print(f"\n{title}")
    print(f"목표: {presenter_session.count}문제 전부 돌파")
    print(f"목숨: {presenter_session.lives}/{KANA_GAME_LIVES}")

    for index, (word, romaji, reading, meaning) in enumerate(questions, start=1):
        choices = build_word_meaning_choice(meaning, items)
        presenter_session.index = index
        presenter_session.expected_symbol = word
        presenter_session.expected_romaji = meaning
        presenter_session.choices = choices
        print(f"\n문제 {index}/{presenter_session.count} | 목숨 {presenter_session.lives}/{KANA_GAME_LIVES}")
        print(f"{word} 의 뜻은?")
        print(f"읽기 힌트: {reading} / {romaji}")
        for choice_index, choice_meaning in enumerate(choices, start=1):
            print(f"{choice_index}. {choice_meaning}")

        answer = input("> ").strip()
        result = submit_word_meaning_answer(presenter_session, answer)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="meaning", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            print(f"연속 정답: {presenter_session.streak}")
        else:
            print(f"오답. 정답은 {result.correct_answer}.")
            print(f"남은 목숨: {presenter_session.lives}/{KANA_GAME_LIVES}")
        if result.finished:
            break

    if (presenter_session.lives or 0) > 0 and presenter_session.index >= presenter_session.count:
        print("\n게임 승리. 모든 단어를 끝까지 돌파했습니다.")
    elif (presenter_session.lives or 0) <= 0:
        print("\n게임 종료. 목숨이 모두 사라졌습니다.")
    print(f"결과: {presenter_session.correct}/{presenter_session.count} 정답, 최고 연속 정답 {presenter_session.best_streak}.")
    service.record_session(session.title, session.mode, correct=presenter_session.correct, total=presenter_session.count)


def run_matching_quiz(
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    content: KanaContentRepository | None = None,
    count: int = KANA_QUESTION_COUNT,
    level: int | None = None,
    mode: str = "matching",
) -> None:
    content = build_content_repository(content)
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_matching_session(content, level=level, count=count, mode=mode)
    pairs = content.matching_pairs(level=level)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        question_entries=session.question_entries,
    )
    print(f"\n{session.title}")

    for index, (_symbol, romaji) in enumerate(presenter_session.question_entries, start=1):
        hiragana, katakana = pairs[romaji]
        katakana_entries = tuple((item[1], key) for key, item in pairs.items())
        choices = build_multiple_choice(romaji, katakana_entries)
        presenter_session.index = index
        presenter_session.expected_symbol = katakana
        presenter_session.expected_romaji = romaji
        presenter_session.choices = choices
        print(f"\n문제 {index}/{presenter_session.count}: {hiragana} 와 같은 소리의 가타카나는?")
        for choice_index, (symbol, _choice_romaji) in enumerate(choices, start=1):
            print(f"{choice_index}. {symbol}")

        answer = input("> ").strip()
        result = submit_choice_answer(presenter_session, answer, compare_symbol=True)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="reading", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            continue
        print(f"오답. 정답은 {result.correct_answer}.")

    print(f"\n결과: {presenter_session.correct}/{presenter_session.count} 정답.")
    service.record_session(
        presenter_session.title,
        presenter_session.mode,
        correct=presenter_session.correct,
        total=presenter_session.count,
    )


def run_particle_meaning_quiz(
    *,
    history_store: StudyHistoryRepository | None = None,
    content: KanaContentRepository | None = None,
    count: int = DEFAULT_QUESTION_COUNT,
) -> None:
    content = build_content_repository(content)
    service = build_learning_service(history_store=history_store)
    service.begin_session()
    session = prepare_particle_meaning_session(content, count=count)
    particles = content.particles()
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        particle_items=session.particle_items,
    )
    print(f"\n{session.title}")

    for index, item in enumerate(presenter_session.particle_items, start=1):
        particle = str(item["particle"])
        reading = str(item["reading"])
        meaning = str(item["meaning"])
        choices = build_particle_meaning_choice(meaning, particles)
        presenter_session.index = index
        presenter_session.expected_symbol = particle
        presenter_session.expected_romaji = meaning
        presenter_session.choices = choices
        print(f"\n문제 {index}/{presenter_session.count}: 조사 {particle}({reading})의 뜻은?")
        for choice_index, (_choice_particle, choice_meaning) in enumerate(choices, start=1):
            print(f"{choice_index}. {choice_meaning}")

        answer = input("> ").strip()
        result = submit_choice_answer(presenter_session, answer)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="particle", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            continue
        print(f"오답. 정답은 {result.correct_answer}.")

    print(f"\n결과: {presenter_session.correct}/{presenter_session.count} 정답.")
    service.record_session(
        presenter_session.title,
        presenter_session.mode,
        correct=presenter_session.correct,
        total=presenter_session.count,
    )


def run_example_romaji_quiz(
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    content: KanaContentRepository | None = None,
    count: int = DEFAULT_QUESTION_COUNT,
) -> None:
    content = build_content_repository(content)
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_example_romaji_session(content, count=count)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        example_items=session.example_items,
    )
    print(f"\n{session.title}")

    for index, (category, script_label, word, romaji, reading, meaning) in enumerate(
        presenter_session.example_items,
        start=1,
    ):
        presenter_session.index = index
        presenter_session.expected_symbol = word
        presenter_session.expected_romaji = romaji
        print(f"\n문제 {index}/{presenter_session.count}: [{script_label} {category}] {word}")
        print(f"읽기 힌트: {reading}")
        print(f"뜻: {meaning}")
        answer = input("> ").strip()
        result = submit_romaji_answer(presenter_session, answer)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="reading", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
        else:
            print(f"오답. 정답은 {result.correct_answer}.")

    print(f"\n결과: {presenter_session.correct}/{presenter_session.count} 정답.")
    service.record_session(
        presenter_session.title,
        presenter_session.mode,
        correct=presenter_session.correct,
        total=presenter_session.count,
    )


def run_confusing_character_quiz(
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
    content: KanaContentRepository | None = None,
    count: int = DEFAULT_QUESTION_COUNT,
) -> None:
    content = build_content_repository(content)
    service = build_learning_service(store, history_store)
    service.begin_session()
    session = prepare_confusing_character_session(content, count=count)
    presenter_session = QuizSession(
        title=session.title,
        mode=session.mode,
        entries=session.entries,
        count=session.count,
        confusing_items=session.confusing_items,
    )
    print(f"\n{session.title}")

    for index, (script_label, symbol, romaji, other_symbol, other_romaji, note) in enumerate(
        presenter_session.confusing_items,
        start=1,
    ):
        choices = build_kana_question_items(((symbol, romaji), (other_symbol, other_romaji)), count=2)
        presenter_session.index = index
        presenter_session.expected_symbol = symbol
        presenter_session.expected_romaji = romaji
        presenter_session.current_hint = note
        presenter_session.choices = choices
        print(f"\n문제 {index}/{presenter_session.count}: [{script_label}] {romaji} 에 해당하는 문자는?")
        for choice_index, (choice_symbol, _choice_romaji) in enumerate(choices, start=1):
            print(f"{choice_index}. {choice_symbol}")

        answer = input("> ").strip()
        result = submit_choice_answer(presenter_session, answer, compare_symbol=True)
        service.record_answer(result.wrong_symbol, result.wrong_expected, result.wrong_answer,
                              is_correct=result.is_correct, question_kind="reading", mode=presenter_session.mode)
        if result.is_correct:
            print("정답.")
            print(f"힌트: {presenter_session.current_hint}")
            continue
        print(f"오답. 정답은 {result.correct_answer}.")
        print(f"힌트: {presenter_session.current_hint}")

    print(f"\n결과: {presenter_session.correct}/{presenter_session.count} 정답.")
    service.record_session(
        presenter_session.title,
        presenter_session.mode,
        correct=presenter_session.correct,
        total=presenter_session.count,
    )


def run_wrong_answer_review(
    store: WrongAnswerRepository,
    *,
    history_store: StudyHistoryRepository | None = None,
) -> None:
    service = build_learning_service(store, history_store)
    entries = service.wrong_answer_entries()
    session = prepare_wrong_answer_review_session(entries)
    if session is None:
        print("\n아직 오답 기록이 없습니다.")
        return
    run_romaji_quiz(session.title, entries, store, history_store=history_store, count=session.count, mode=session.mode)


def run_kana_level_menu(
    script: str,
    label: str,
    store: WrongAnswerRepository,
    history_store: StudyHistoryRepository,
    *,
    content: KanaContentRepository | None = None,
    quiz_kind: str = "romaji",
) -> None:
    content = build_content_repository(content)
    service = build_learning_service(store, history_store)
    while True:
        if quiz_kind == "matching":
            unlocked_level = min(service.unlocked_kana_level("hiragana"), service.unlocked_kana_level("katakana"))
        else:
            unlocked_level = service.unlocked_kana_level(script)
        max_selectable_level = max_selectable_kana_level(quiz_kind=quiz_kind, max_kana_level=MAX_KANA_LEVEL)
        unlocked_level = clamp_unlocked_level(unlocked_level, max_selectable_level)
        clear_screen()
        print(f"\n{label} 레벨 선택")
        for level in range(1, max_selectable_level + 1):
            status = "해금" if level <= unlocked_level else "잠김"
            print(f"{level}. Lv.{level} {content.kana_level_label(level)} ({status})")
        print("0. 돌아가기")
        choice = input("> ").strip()

        if choice == "0":
            return
        if not choice.isdigit() or int(choice) not in range(1, max_selectable_level + 1):
            print("레벨 번호를 다시 입력하세요.")
            pause_if_interactive()
            continue

        level = int(choice)
        if level > unlocked_level:
            print("아직 잠긴 레벨입니다. 이전 레벨에서 80% 이상 정답을 기록하면 해금됩니다.")
            pause_if_interactive()
            continue

        level_label = content.kana_level_label(level)
        if quiz_kind == "choice":
            title = f"{label} 선택 Lv.{level} {level_label}"
            run_choice_quiz(
                title,
                content.kana_entries(script, level=level),
                store,
                history_store=history_store,
                mode=kana_level_mode(script, level, mode="choice"),
            )
        elif quiz_kind == "matching":
            run_matching_quiz(
                store,
                history_store=history_store,
                content=content,
                level=level,
                mode=f"matching:level{level}",
            )
        elif level == 4:
            title = f"{label} Lv.{level} {level_label}"
            run_word_meaning_game(
                title,
                collect_word_meaning_items(script, content),
                store,
                history_store=history_store,
                mode=kana_level_mode(script, level, mode="word"),
            )
        else:
            title = f"{label} Lv.{level} {level_label}"
            run_romaji_game(
                title,
                content.kana_entries(script, level=level),
                store,
                history_store=history_store,
                mode=kana_level_mode(script, level),
            )
        pause_if_interactive()
        return


def print_wrong_answer_summary(store: WrongAnswerRepository) -> None:
    service = build_learning_service(store)
    data = service.wrong_answer_data()
    if not data:
        print("\n오늘 복습할 오답이 없습니다.")
        return

    print("\n오답 기록")
    for symbol, item in sorted(data.items(), key=lambda pair: int(pair[1]["count"]), reverse=True):
        print(f"- {symbol}: {item['romaji']} ({item['count']}회, 마지막 입력 {item['last_answer']})")


def print_study_history_summary(history_store: StudyHistoryRepository) -> None:
    service = build_learning_service(history_store=history_store)
    print()
    for line in service.study_history_lines():
        print(line)


def print_reference_for_script(script: str, content: KanaContentRepository | None = None) -> None:
    content = build_content_repository(content)
    label = "히라가나" if script == "hiragana" else "가타카나"
    print(f"\n{label} 헷갈리는 쌍")
    for left, right, note in content.confusing_pairs(script):
        print(f"- {left} / {right}: {note}")

    print(f"\n{label} 촉음 예문")
    for word, romaji, reading, meaning in content.sokuon_examples(script):
        print(f"- {word}: {romaji}, {reading}, {meaning}")

    print(f"\n{label} 읽기 예문")
    for word, romaji, reading, meaning in content.reading_examples(script):
        print(f"- {word}: {romaji}, {reading}, {meaning}")


def print_particle_reference(content: KanaContentRepository | None = None) -> None:
    content = build_content_repository(content)
    print("\n조사")
    for item in content.particles():
        print(f"- {item['particle']} ({item['reading']}): {item['meaning']}")
        print(f"  {item['note']}")
        for example in item["examples"]:
            print(f"  예: {example}")

    print("\n초보용 바로 써먹는 세트")
    for pattern in content.beginner_patterns():
        print(f"- {pattern}")


def print_original_markdown() -> None:
    content = read_resource_text("일본어.md")
    if content is None:
        print("\n일본어.md 파일을 찾을 수 없습니다.")
        return
    print("\n일본어.md 원문")
    print(content)


def run_reference_menu() -> None:
    content = create_kana_content_repository()
    while True:
        clear_screen()
        print("\n참고 자료")
        print("1. 히라가나 헷갈리는 쌍/예문")
        print("2. 가타카나 헷갈리는 쌍/예문")
        print("3. 조사와 바로 쓰는 문장")
        print("4. 일본어.md 원문 전체 보기")
        print("0. 돌아가기")
        choice = input("> ").strip()

        if choice == "1":
            print_reference_for_script("hiragana", content)
            pause_if_interactive()
        elif choice == "2":
            print_reference_for_script("katakana", content)
            pause_if_interactive()
        elif choice == "3":
            print_particle_reference(content)
            pause_if_interactive()
        elif choice == "4":
            print_original_markdown()
            pause_if_interactive()
        elif choice == "0":
            return
        else:
            print("메뉴 번호를 다시 입력하세요.")


def run_demo() -> None:
    content = create_kana_content_repository()
    print("かな Trainer 데모")
    print("문제: し 의 읽는 법은?")
    print("> shi")
    print("정답.")
    print("문제: ka 에 해당하는 문자는?")
    choices = build_multiple_choice("ka", content.kana_entries("hiragana"), rng_seed=7)
    for index, (symbol, _romaji) in enumerate(choices, start=1):
        print(f"{index}. {symbol}")


def print_chat_response(response: ChatResponse) -> int:
    print(response.answer)
    labels = tuple(dict.fromkeys(source["label"] for source in response.sources))
    if labels:
        print("출처: " + ", ".join(labels))
    if response.suggestions:
        print("다음과 같이 질문해 보세요.")
        for suggestion in response.suggestions:
            print(f"- {suggestion}")
    if response.code == "DATABASE_ERROR":
        return 2
    return 0 if response.code in ("OK", "NO_DATA") else 1


def run_chat_menu(service: LearningChatService) -> None:
    print("\n학습 질문. 0 또는 /back을 입력하면 메뉴로 돌아갑니다.")
    while True:
        message = input("> ").strip()
        if message in ("0", "/back"):
            return
        if message:
            print_chat_response(service.ask(message))


def run_menu() -> None:
    configure_stdio()
    database = create_learning_database()
    store = create_wrong_answer_store(database)
    history_store = create_study_history_store(database)
    content = create_kana_content_repository(database)
    chat = create_chat_service(database)

    while True:
        clear_screen()
        print("\nかな Trainer")
        for number, label in MAIN_MENU_OPTIONS:
            print(f"{number}. {label}")
        choice = input("> ").strip()

        if choice == "1":
            run_kana_level_menu("hiragana", "히라가나", store, history_store, content=content)
        elif choice == "2":
            run_kana_level_menu("katakana", "가타카나", store, history_store, content=content)
        elif choice == "3":
            run_kana_level_menu("matching", "히라가나-가타카나 매칭", store, history_store, content=content, quiz_kind="matching")
        elif choice == "4":
            run_kana_level_menu("hiragana", "히라가나 4지선다", store, history_store, content=content, quiz_kind="choice")
        elif choice == "5":
            run_particle_meaning_quiz(history_store=history_store, content=content)
        elif choice == "6":
            run_confusing_character_quiz(store, history_store=history_store, content=content)
        elif choice == "7":
            run_wrong_answer_review(store, history_store=history_store)
        elif choice == "8":
            print_wrong_answer_summary(store)
        elif choice == "9":
            print_study_history_summary(history_store)
        elif choice == "10":
            run_reference_menu()
        elif choice == "11":
            run_chat_menu(chat)
        elif choice == "0":
            print("다음에 또 연습해요.")
            return
        else:
            print("메뉴 번호를 다시 입력하세요.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="히라가나와 가타카나를 연습하는 CLI 학습 앱.")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--demo", action="store_true", help="입력 없이 데모 출력을 보여준다.")
    modes.add_argument("--gui", action="store_true", help="터미널풍 GUI 앱으로 실행한다.")
    modes.add_argument("--ask", metavar="질문", help="학습 자료와 내 기록에 한 번 질문한다.")
    args = parser.parse_args(argv)

    try:
        if args.gui:
            from .gui import run_gui

            return run_gui()

        configure_stdio()
        if args.ask is not None:
            return print_chat_response(create_chat_service().ask(args.ask))
        if args.demo:
            run_demo()
            return 0

        run_menu()
        return 0
    except (sqlite3.Error, OSError, ValueError) as error:
        print(f"학습 저장소를 읽거나 저장할 수 없습니다. DB 경로와 기존 JSON 파일을 확인해 주세요. ({error})", file=sys.stderr)
        return 2
    except (EOFError, KeyboardInterrupt):
        print("\n학습을 중단했습니다. 제출한 답안은 보존됩니다.")
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
