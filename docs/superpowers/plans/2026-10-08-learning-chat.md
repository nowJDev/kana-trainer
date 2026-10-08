# DB 기반 학습 질의응답 구현 계획.

For agentic workers: REQUIRED SUB-SKILL: subagent-driven-development. 단계는 체크박스로 관리한다.

Goal. 승인된 설계의 학습 콘텐츠·개인 기록 자연어 조회를 기존 GUI/CLI에 제공한다.
Architecture. SQLite 어댑터 → 고정 조회 → 규칙/로컬 Semantic 의도 판별 → 공통 질의 서비스 → GUI/CLI.
Tech Stack. Python 3.11, sqlite3, unittest, Tkinter, 선택 설치 ONNX Runtime/tokenizers, PyInstaller.

## Task 1. DB와 이전.

Files. Create kana_trainer/database.py, tests/test_database.py. 기존 content.py/storage.py/domain.py/kana.py를 전체 읽고 계약을 유지한다.

- [x] RED. 임시 경로 LearningDatabase 초기화, 전체 콘텐츠 동등성, JSON 백업·이전 멱등성, 손상 JSON 롤백, 답안 유형별 통계 테스트를 작성한다.

```python
with tempfile.TemporaryDirectory() as directory:
    database = LearningDatabase(Path(directory) / 'learning.db')
    self.assertEqual(SQLiteKanaContentRepository(database).kana_entries('hiragana'), StaticKanaContentRepository().kana_entries('hiragana'))
```

- [x] 실행. python -B -m unittest discover -s tests -p test_database.py -v. 구현 전 DB API 부재를 확인한다.
- [x] GREEN. 여섯 테이블, 정적 콘텐츠 seed, 매개변수 고정 조회, 트랜잭션 이전과 백업, 기존 포트 어댑터, 개별 답안 기록과 기간 필터를 구현한다.
- [x] 검증. 신규 DB 테스트와 기존 test_quiz.py를 실행한다. 기존 JSON에 쓰지 않는지 확인한다.

## Task 2. 자연어와 질의 서비스.

Files. Create kana_trainer/chat.py, kana_trainer/nlp.py, kana_trainer/semantic.py, config/nlp.ko.json, tests/test_chat.py, tests/test_nlp.py, tests/fixtures/nlp-evaluation.json, requirements-semantic.txt, scripts/install_semantic_model.py, scripts/evaluate_nlp.py.

- [x] RED. 읽기·뜻·조사·문자 비교·오답·통계·해금, 로마자 중복 후보, 복수 의도, 미등록·범위 밖·DB 장애·모델 폴백의 응답 테스트를 작성한다.

```python
response = LearningChatService(database).ask('し는 어떻게 읽어?')
self.assertEqual(response.code, 'OK')
self.assertIn('shi', response.answer)
self.assertTrue(response.sources)
```

- [x] 실행. python -B -m unittest discover -s tests -p test_chat.py -v. 서비스 부재를 확인한다.
- [x] GREEN. 허용 의도·조건 추출, 단일 조회와 명확화 응답, 읽기 전용 서비스, 실제 로컬 ONNX sentence encoder와 점수/마진 판별, 오프라인 fallback을 구현한다.
- [x] 검증. python -B scripts/evaluate_nlp.py --model-dir <검증 모델 경로>. 실제 모델로 독립 예문 평가, 미지원/모호/복수 거절, semantic 사용률과 실패 문장을 기록한다. 경로는 실행 인자로 전달한다.

## Task 3. 퀴즈 기록·GUI·CLI 통합.

Files. Modify composition.py, ports.py, session.py, presenter.py, gui.py, cli.py, navigation.py, gui_main.py, kana-trainer.spec, .github/workflows/release.yml, tests/test_gui.py, tests/test_cli.py, tests/test_terminal.py. Create tests/test_chat_integration.py.

- [x] RED. 기본 조립의 SQLite 사용, 정답과 오답의 유형별 기록, 뜻 오답의 로마자 복습 제외, GUI 질문·비동기 완료/닫기, CLI --ask 및 종료코드 테스트를 작성한다.
- [x] GREEN. 기본 DB 초기화와 이전, 공통 질의 서비스, 메뉴 11, 단발 --ask, GUI 작업 스레드와 stale-result 방지, 기존 포트 호환, 모든 답안 기록·세션 연결, 배포 진입점·전체 CI 테스트를 연결한다.
- [x] 검증. 대상 테스트 후 python -B -m unittest discover -s tests -v. 임시 사용자 데이터로 퀴즈/질문/기록/종료를 확인한다.

## Task 4. 배포·전체 리뷰·문서.

Files. Modify README.md, CHANGELOG.md, requirements-build.txt when semantic bundle requires runtime. Create docs/reviews/2026-10-08-learning-chat.md, docs/current-state.md, docs/design-progress-checklist.md.

- [x] 검증. 전체 unittest, AST 문법 검사, git diff --check, PyInstaller 빌드. 임시 프로필과 모델 경로로 exe 실행하여 시작과 질의/종료를 확인한다.
- [x] 리뷰. 별도 에이전트의 스펙 리뷰 → 품질 리뷰. 중요 발견을 수정하고 관련 테스트를 재실행한다.
- [x] 문서. 실제 평가 수치·모델 라이선스·설치/오프라인 실행·이전/백업·복구·통계 한계·검증 환경을 기록한다.
- [x] 커밋. 관련 파일만 한글 제목 + 빈 줄 + bullet 본문으로 커밋한다. 로컬 반영 전 원본 사용자 변경을 재확인한다. 초기 구현 범위에서는 원격 푸시를 제외했고 후속 승인으로 Task 5를 추가했다.

## Task 5. 후속 원격 전달과 정리.

승인. 2026-10-08 사용자의 전체 커밋·푸시·필요한 병합·삭제 가능한 이전/임시 파일 정리·마지막 인수인계 요청.

- [x] Git과 원격 최신 상태를 확인한다. 기능 브랜치는 이미 main에 병합됐고 열린 PR과 추가 병합할 원격 변경이 없다.
- [x] 검증된 기능 커밋을 origin/main에 일반 푸시하고 원격 해시 일치를 확인한다.
- [x] 자동 Release 작업의 161개 테스트, Windows 빌드, v0.4.0 게시 성공을 확인한다.
- [x] 출처와 삭제 경계를 확인한 이전 배포 파일·build/cache·완료된 작업 트리/브랜치·테스트 임시 폴더 9개를 정리한다.
- [x] 최신 exe·실행 환경과 사용자 기록·백업·설정·모델, Git 버전 이력을 보존한다.
- [x] 배포·정리 증거와 미검증 범위를 운영 문서에 반영한다.

마지막 전달. 문서를 검증·커밋·푸시한 뒤 최종 Git 상태와 함께 사용자 전역 handovers 폴더에 인수인계를 남긴다.
