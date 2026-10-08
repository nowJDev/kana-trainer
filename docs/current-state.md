# 현재 구현과 검증 상태.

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

원격 GitHub 릴리스, 다른 PC·운영체제, 장시간 부하와 모든 한국어 표현은 검증하지 않았다. Windows exe를 다른 PC에서 사용할 때 모델은 별도 복사 또는 설치해야 한다. 설치·백업·복구 방법은 [README](../README.md)를 따른다.
