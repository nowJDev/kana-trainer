# 현재 구현과 검증 상태.

## 생활 한자와 JLPT N5·N4.

[설계](superpowers/specs/2026-12-20-paths-design.md)와 [구현 계획](superpowers/plans/2026-12-20-paths.md)에 따라 한자 15단원과 급수별 10단원을 추가했다. 기존 과정과 무관하게 모든 연습과 각 첫 평가가 열려 있다. 단원별 두 세트는 평가를 시작할 때 교대한다. 20개 제출과 16개 정답이 같은 과정의 다음 평가를 연다. 급수별 대화 듣기는 자유 연습에만 배정한다. [검토 기록](reviews/2026-12-20-paths.md)과 [검수 장부](reviews/2026-12-20-paths.csv)에서 텍스트 4,600개와 합성 음원 40개의 검증 방법을 구분했다.

현재 IndexedDB는 v4, 전체 백업은 v3다. v2는 기본·입문만 교체한다. v1과 Windows 자료는 기본만 교체한다. 이전 웹 앱으로 내리면 새 DB를 열 수 없다. 문제가 생기면 현재 커밋에서 `VITE_PATHS_READONLY=1`로 빌드해 단원 출제만 차단한다. 기록 열람과 재내보내기를 유지한다.

## 생활 주제별 연습.

[장기 목표 설계](superpowers/specs/2026-12-20-life-design.md)와 [구현 계획](superpowers/plans/2026-12-20-life.md)에 따라 자유·맞춤에서 10주제와 기초·생활·응용을 고를 수 있다. 기초가 기본이며 모든 범위를 처음부터 이용할 수 있다. 어휘 1,500개, 조사 300문장, 문형 100개의 300예문, 두 사람의 대화 500장면을 포함해 확장 학습은 33유형 7,503문항이다. [공개 장부](reviews/2026-12-20-life.csv)와 [재현 방법](reviews/2026-12-20-life.md)에 분량과 검수 범위를 정리했다.

첫 공개판의 고정 과정은 2,723문항에서 사용하던 범위와 채점 방식을 유지한다. 약점 복습은 마지막 학습 난이도 이하에서 같은 목표를 한 번만 낸다. 홈은 기록에 저장된 복습 일정 건수, 확장 화면은 풀 수 있는 목표 수를 표시한다. 사라진 목표가 있는 외부 백업에서는 두 수가 다를 수 있다. 이번 공개에서 철회한 목표는 없다.

## 일본어 확장 학습 첫 공개판.

[입문 과정 설계](superpowers/specs/2026-12-20-expansion-design.md)와 [구현 계획](superpowers/plans/2026-12-20-expansion.md)에 따라 기존 두 문자 체계의 Lv.1~4를 보존하고 공통 Lv.5~10을 추가했다. 자유 연습은 즉시 시작할 수 있다. 한쪽 Lv.4를 16/20 이상으로 통과하면 공통 과정에 도전할 수 있다.

첫 공개판은 33유형 2,723문항, 8가지 학습 방식과 목표별 복습을 제공한다. 검수한 합성 음성은 재생할 때만 요청한다. 재생할 수 없으면 문자 문제로 전환할 수 있다. 후속 한자·시험 과정은 자료와 목표 연결만 가상 사례로 검증했다. [검토 기록](reviews/2026-12-20-expansion.md)에 실제 기기·원어민 검수 등 남은 범위를 기록했다.

첫 공개 당시 IndexedDB v3에서 기본·확장 이력을 분리했고 웹 전체 백업 v2는 양쪽을 포함했다. 기본 백업 v1과 기존 Windows 기록을 가져오면 기본 영역만 교체한다. 큰 백업의 분할 파일은 모두 메모리에 올려 검증하므로 기기 여유 공간과 메모리를 확인한다.

## 웹 학습 노트.

[학습 노트 설계](superpowers/specs/2026-12-20-notebook-design.md)와 [구현 계획](superpowers/plans/2026-12-20-notebook.md)에 따라 홈 바로 시작·읽기 복습, 모바일 하단 탐색, 집중 풀이, 회차·제출 비교와 참고 자료 구역 이동을 적용했다. 설정에서 기기 설정·라이트·다크를 선택한다. 테마는 기록 백업과 별도로 보존한다. 다른 탭에서 기록을 변경하면 복원 전 최신 비교표와 백업을 다시 확인한다.

[검토와 재현 방법](reviews/2026-12-20-notebook.md)에 브라우저 검사 및 실제 기기에서 추가 확인할 내용을 기록했다.

## 웹 기본판.

Windows v0.4.0의 학습 동작을 기준으로 브라우저에서 동작하는 기본판을 구현했다. [승인 설계](superpowers/specs/2026-12-20-web-transition-design.md), [구현 계획](superpowers/plans/2026-12-20-web-transition.md), [검토 기록](reviews/2026-12-20-web.md)을 참고한다. 웹 진입점은 `web/index.html`, 로컬 실행은 `start.bat`이다. 기존 GUI는 `run-kana-trainer.bat`을 사용한다.

브라우저 기본판은 원본 항목 442개와 관계 10개를 바탕으로 학습·기록·참고 자료·규칙 기반 질문을 제공한다. SQLite와 이전 JSON, 웹 백업은 기기 안에서 검증한 뒤 확인을 거쳐 교체한다. 선택형 의미 분류 모델은 별도 검증 후 제공할 예정이다. 실제 Android와 iOS 기기에서의 터치·키보드 동작과 고급 모델은 미검증이다.

[대량 기록 개선](reviews/2026-12-20-large-history.md)에서 IndexedDB v2를 도입했다. v1 기록은 그대로 읽고 JSON 백업 형식은 유지한다. 다른 탭에 이전 버전이 열려 있으면 닫고 새로고침한다. 현재 복구용 빌드는 v4를 읽을 수 있어야 한다.

[Pages 워크플로](../.github/workflows/pages.yml)는 main에서 Node 24로 빌드한다. 배포 실패 시 기존 정상 배포를 유지하고 이전 정상 커밋으로 복구하는 변경을 검토한다. 버전이 높은 DB를 발견하면 쓰기를 중지하며 사이트 데이터 삭제를 복구 수단으로 사용하지 않는다.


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
