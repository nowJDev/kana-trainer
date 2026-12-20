# 현재 구현과 검증 상태.

## 2026-12-20 웹 개발 환경과 설계.

기준선 `28e5969`의 Windows v0.4.0을 유지한다. [웹 전환 설계](superpowers/specs/2026-12-20-web-transition-design.md)는 검토안이다. 현재 웹은 환경 확인 화면만 제공한다. `start.bat`은 Vite, `run-kana-trainer.bat`은 기존 Python GUI를 연다. [환경 검토 기록](reviews/2026-12-20-web-environment.md)에 검증 경로와 미검증 범위를 정리했다.

기본 질문 9종, 학습과 기록 이전을 검증한 뒤 기본판을 먼저 출시한다. 선택 모델은 검증 후 별도 추가한다. 웹 기능 구현과 Pages 배포는 시작하지 않았다. 다음 단계는 상세 설계 검토와 구현 계획 수립이다.

## Windows v0.4.0 구현 기준.

- 버전. 0.4.0, 기준선 06e5e10.
- 구현. SQLite 학습 콘텐츠·기록, 규칙/로컬 임베딩 의도 분류, 공통 질의 서비스, GUI/CLI 메뉴 11과 --ask.
- 경계. 생성형 답변·임의 SQL·HTTP 서버·질문에 의한 데이터 변경을 지원하지 않는다. 사용자 기록을 외부로 전송하지 않는다.
- 데이터. 원본 JSON과 백업 보존, 트랜잭션 이전과 중복 이전 방지. 읽기·뜻·조사 답안 구분, 완료 세션과 중단 답안 구분.
- 아키텍처. 콘텐츠·오답·학습 기록 포트의 SQLite 어댑터와 기존 QuizSession을 사용한다. 채팅은 읽기 전용 DB 연결을 사용한다.

## 검증 증거.

2026-10-08 Windows x64, Python 3.11.9, PyInstaller 6.20.0에서 검증했다. 모델 추론은 ONNX Runtime 1.30.0, tokenizers 0.23.2, numpy 2.3.4, CPU에서 실행했다.

| 검증 | 결과 |
|---|---|
| 전체 unittest | 161개 통과, 실패·skip 없음 |
| DB와 기존 콘텐츠 동등성·이전·백업·롤백 | 자동 테스트 통과 |
| 기존 기록 사본 이전 | 원본 바이트 보존·중복 이전 방지 확인 |
| 독립 모델 평가 40문장 | 지원 23/25(92%), 미지원 오수락 0/9, 모호 3/3·복수 3/3 거절 |
| 별도 작성 질문 27문장 | 지원 13/14(92.9%), 미지원 오수락 0/7, 모호 3/3·복수 3/3 거절 |
| 실제 모델 동시 질의 | 준비된 모델로 8스레드 200회 정상 처리 |
| 실제 CLI 프로세스 | 읽기·뜻·조사·통계·해금과 미지원·DB 오류 종료 코드 확인 |
| 정적 검사 | 소스 AST·git diff --check 통과 |
| PyInstaller | clean 빌드 성공, 모델 파일 별도 |
| 실제 배포 GUI | 메뉴 11에서 semantic 질문 `ねこ를 한국말로 바꾸면 뭐야` → 뜻·출처 표시, 정상 종료 코드 0 |
| 질의 직후 창 닫기 | 배포 exe 정상 종료 코드 0 |

최초 패키징에서 PATH의 오래된 Java VC DLL이 포함되어 모델 질의 중 충돌했다. 시스템 VC 런타임 세트를 먼저 수집하도록 수정하고 Analysis TOC와 실제 exe로 해결을 확인했다. 테스트·CLI·배포 검증은 임시 데이터와 별도 프로필에서 수행했다.

## 재현 명령.

저장소 루트에서 설치된 가상환경을 사용한다. 전체 테스트는 개인 기록과 분리한 경로로 실행한다.

```powershell
$testRoot = Join-Path $env:TEMP ("kana-tests-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $testRoot | Out-Null
$env:KANA_TRAINER_DB_PATH = Join-Path $testRoot "learning.db"
$env:KANA_TRAINER_WRONG_PATH = Join-Path $testRoot "wrong.json"
$env:KANA_TRAINER_HISTORY_PATH = Join-Path $testRoot "history.json"
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v
.\.venv\Scripts\python.exe scripts/evaluate_nlp.py
.\.venv\Scripts\python.exe -m PyInstaller --clean --noconfirm kana-trainer.spec
```

## 제한과 운영.

모델이 없어도 규칙 질의를 처리한다. 보수적인 점수·마진 때문에 일부 지원 표현은 UNKNOWN으로 거절되며 표현을 바꾸어야 한다. 기존 날짜 없는 오답은 기간 통계에서 제외한다. 기존 세션만으로는 항목 종류·제출 유형별 예정 문항 수를 알 수 없다. 앱의 로컬 날짜를 사용한다. 긴 대화 문맥은 보존하지 않는다.

다른 PC·운영체제, 장시간 부하와 모든 한국어 표현은 검증하지 않았다. Windows exe를 다른 PC에서 사용할 때 모델은 별도 복사 또는 설치해야 한다. 설치·백업·복구 방법은 [README](../README.md)를 따른다.

## 원격 배포와 정리.

2026-10-08 후속 요청으로 전체 커밋·푸시·필요한 병합·임시 파일 정리와 인수인계를 승인받았다. 기능 커밋 `1544ac0`은 main에 병합하고 origin/main에 일반 푸시했다. 추가 병합할 열린 PR이나 원격 변경은 없었다.

[GitHub Release 작업](https://github.com/nowJDev/kana-trainer/actions/runs/37738198434)은 전체 161개 테스트(9.274초), Windows exe 빌드, [v0.4.0 릴리스](https://github.com/nowJDev/kana-trainer/releases/tag/v0.4.0) 게시를 모두 성공했다. 공개 asset은 KanaTrainer.exe 하나다. 로컬 실행 파일의 실제 질의·종료를 검증했으며, CI가 만든 별도 실행 파일의 GUI 실동작은 아직 확인하지 않았다.

이전 v0.3.1 exe/portable zip, 이전 build와 Python 캐시, 완료된 feature/db-learning-chat 작업 트리·브랜치, 테스트 임시 폴더 9개를 정리했다. 최신 로컬 dist/KanaTrainer.exe와 실행용 .venv, 사용자 DB·기존 JSON·백업·설정·로컬 모델은 보존했다. 과거 Git 커밋·태그·GitHub 릴리스는 변경 이력으로 유지한다. 인수인계 문서는 사용자 전역 handovers 폴더에 별도로 작성한다.
