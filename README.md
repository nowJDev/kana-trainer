# Kana Trainer

**[브라우저에서 바로 학습하기](https://nowjdev.github.io/kana-trainer/)**

히라가나·가타카나를 로마자로 읽고, 같은 소리를 찾고, 단어와 조사의 뜻을 연습하는 웹 앱입니다. 가입이나 일본어 입력기가 필요 없습니다. Windows v0.4.0도 계속 사용할 수 있습니다.

## 웹에서 학습하기

1. 히라가나 또는 가타카나를 누르고 Lv.1부터 시작합니다. 로마자 입력은 Enter, 선택형은 버튼 또는 숫자 키, 중단은 Esc를 사용합니다.
2. 읽기 게임에서 20문제 중 16문제 이상 맞히면 다음 단계가 열립니다. 목숨을 모두 써도 16개 이상 맞히면 단계가 열립니다. 매칭은 양쪽 문자에서 공통으로 열린 레벨까지만 제공합니다.
3. 오답 노트에서 반복해서 틀린 글자를 확인하고 읽기 오답을 복습합니다. 학습 기록에서 세션과 실제 제출 정답률을 따로 확인할 수 있습니다. 중단한 회차는 제출 답안만 남습니다.
4. 참고 자료에서 가나표와 원문을 봅니다. 학습 질문에서는 읽기·뜻·설명·예문·비교·오답·통계·해금·도움말을 지원합니다. `し는 어떻게 읽어?`, `ねこ 뜻 알려줘`, `이번 주 히라가나 오답 5개`처럼 한 번에 한 가지씩 입력하세요. 기본판은 규칙 기반이며 Windows 선택형 모델의 고급 표현 인식은 포함하지 않습니다.

## 일본어 확장 학습

[확장 학습 열기](https://nowjdev.github.io/kana-trainer/#course). 기존 두 문자 바로 시작, 기본 오답과 기록은 그대로 이용할 수 있습니다.

- 문자·단어·조사와 문법·짧은 글·회화·듣기의 33가지 유형을 자유롭게 풉니다. 맞춤 연습은 문제 유형, 문자, 범위와 길이를 지정합니다.
- 히라가나나 가타카나 중 하나에서 Lv.4 16/20 이상이면 공통 Lv.5에 도전할 수 있습니다. 공통 단계는 목숨 제한 없이 20문제를 마치고 16문제 이상 맞히면 통과합니다. Lv.10까지 음성 없이 진행할 수 있습니다.
- 오늘의 문제 10개, 시간 도전 60초, 목숨 3개로 시작하는 생존, 종합 평가 50개와 약점 복습을 제공합니다. 일정은 뜻·철자·듣기 등 목표별로 계산합니다. 시간 도전·생존과 같은 날의 오늘 문제 재도전은 일정에서 제외합니다.
- 확장 오답은 같은 목표를 도움 없이 맞히면 해결로 옮깁니다. 오답 비우기는 학습 기록과 복습 예정일을 보존합니다. 기본 학습 질문의 통계는 기본 기록에 한합니다.
- 듣기에서는 재생을 누른 문제의 정적 음원만 요청합니다. 재생 실패 시 문자 문제로 계속할 수 있습니다. [합성 음성 이용 조건](web/public/audio/credits.txt)과 [검수 범위](docs/reviews/2026-12-20-audio.md)를 확인하세요.

## 기록 옮기기

학습 기록은 현재 브라우저의 IndexedDB에 남습니다. 글자 크기는 localStorage에 저장합니다. 다른 기기, 브라우저 프로필, 개발 주소와 공개 주소 사이에 자동 동기화되지 않습니다. 사이트 데이터를 지우기 전 **설정 → 전체 백업 저장**을 사용하세요. 백업 파일에는 개인 답안이 포함됩니다.

- Windows 앱을 닫고 사용자 홈의 `.kana-trainer/learning.db`를 복사합니다. 웹의 **설정 → 파일 선택**에서 복사본을 선택하세요. 웹 백업 JSON도 같은 곳에서 복원합니다.
- DB가 없는 이전 버전은 `wrong-answers.json`과 `study-history.json`을 함께 선택합니다. 기존 웹 기록이 있는 경우 구형 파일 하나만으로 교체할 수 없습니다.
- 미리보기에서 전후 수치와 해금 상태를 대조합니다. 기존 기록이 있으면 먼저 별도 백업을 저장하고 확인합니다. **전체 백업(v2)은 기본과 확장 기록을 함께 교체합니다.** 기본 학습 JSON(v1), 구형 파일과 SQLite는 기본 학습만 교체합니다. 확장 학습에서 이미 시작한 공통 과정의 입장 기록은 유지됩니다. 다른 탭에서 기록이 바뀌었다면 새로고침한 후 다시 비교하세요.
- 파일은 브라우저 안에서 처리합니다. 일반 파일은 합계 32 MiB까지 지원합니다. 더 큰 전체 백업은 조각을 모두 저장해 ‘분할 백업 전체 선택’에서 함께 불러오세요. 기기에 복원을 위한 여유 메모리가 필요합니다. SQLite 처리 시간은 최대 30초입니다. 날짜가 없는 이전 오답은 기간 조회에서 제외됩니다. 오답 초기화 후에도 제출·세션 통계는 보존됩니다.

## 웹 개발과 배포

Node.js 24와 npm을 권장합니다. Windows에서는 `start.bat`이 의존성을 확인한 후 [로컬 앱](http://127.0.0.1:5174/kana-trainer/)을 엽니다. 포트 5174가 사용 중이면 종료합니다. 개발 서버를 중지할 때는 Ctrl+C를 사용하세요.

```powershell
npm ci
npm test
npm run build
npm run check:web
node scripts/check-course.mjs
node scripts/check-course-path.mjs
npm run dev
```

`npm run check:web`은 설치된 Chrome에서 별도 프로필로 빌드 결과를 확인합니다. `CHROME_CHANNEL`은 msedge, firefox, webkit도 지원합니다. Firefox와 WebKit은 Playwright용 브라우저가 필요합니다. `npm run preview`로 정적 빌드를 직접 확인할 수도 있습니다.

`main` 푸시 시 [배포 작업](.github/workflows/pages.yml)이 테스트와 빌드에 성공한 `web/dist/`만 GitHub Pages에 게시합니다. Windows용 `dist/`는 별도입니다. [라이선스 고지](web/public/licenses.txt)와 [검증 범위](docs/current-state.md)를 참고하세요.

---

아래는 기존 Windows v0.4.0의 실행 및 운영 안내입니다. 파일 경로, 선택 모델과 배포 명령은 Windows 버전에 해당합니다.


## Windows 빠른 실행

Windows에서는 배치 파일로 GUI를 바로 실행할 수 있습니다.

```powershell
.\run-kana-trainer.bat
```

Python 명령으로 실행하려면 아래 명령을 사용합니다.

```powershell
python -m kana_trainer --gui
```

CLI 모드로 실행하려면 옵션 없이 실행합니다.

```powershell
python -m kana_trainer
```

입력 없이 간단히 동작을 확인하려면 데모 모드를 사용할 수 있습니다.

```powershell
python -m kana_trainer --demo
```

## 주요 기능

- 히라가나와 가타카나 로마자 입력 게임.
- 로마자 보고 히라가나 4지선다 선택.
- 히라가나와 가타카나 매칭.
- 단어를 보고 한국어 뜻 맞히기.
- 조사 뜻 맞히기.
- 헷갈리는 문자 2지선다 선택.
- 틀린 문자 오답 복습.
- 학습 기록과 정답률 요약.
- `일본어.md` 기반 참고 자료와 원문 보기.
- SQLite 기반 일본어 학습 데이터·오답·학습 기록 자연어 조회.

## 가나 레벨

히라가나와 가타카나 로마자 입력 게임은 4단계로 진행됩니다.

| 레벨 | 내용 | 설명 |
|---|---|---|
| Lv.1 | 기본 | 기본 오십음 문자입니다. |
| Lv.2 | 탁음·반탁음 | `が`, `ぱ`처럼 점이나 동그라미가 붙은 문자입니다. |
| Lv.3 | 작은 글자 조합 | `きゃ`, `ショ`처럼 작은 글자가 결합된 문자입니다. |
| Lv.4 | 단어 뜻 맞히기 | 단어를 보고 한국어 뜻을 고르는 4지선다입니다. |

Lv.1은 항상 열려 있습니다.
이전 레벨에서 정답률 80% 이상을 기록하면 다음 레벨이 열립니다.

## 게임 방식

히라가나와 가타카나 로마자 입력 게임은 목숨 3개로 시작합니다.

- 정답을 맞히면 다음 문제로 넘어갑니다.
- 오답도 한 번 나온 문제로 소비됩니다.
- 목숨이 0이 되면 게임이 종료됩니다.
- 문제를 끝까지 통과하면 게임 승리입니다.

Lv.4 단어 뜻 맞히기는 각 스크립트별 100개 이상의 단어 풀을 사용합니다.
현재 단어 풀은 히라가나 109개, 가타카나 109개입니다.

## 출제 수

| 모드 | 기본 문항 수 | 중복 출제 |
|---|---:|---|
| 가나 입력 게임 | 20문항 | 없음 |
| 로마자 보고 히라가나 선택 | 20문항 | 없음 |
| 히라가나-가타카나 매칭 | 20문항 | 없음 |
| 단어 뜻 맞히기 | 20문항 | 없음 |
| 조사 뜻 맞히기 | 10문항 | 없음 |
| 헷갈리는 문자 선택 | 10문항 | 없음 |

단어 뜻 맞히기는 사용 가능한 문제 풀이 요청 문항 수보다 적으면 풀 크기까지만 출제합니다.

## 학습 질문.

GUI와 CLI의 메뉴 `11. 학습 질문`에서 질문을 입력합니다. CLI에서는 한 번만 질문할 수도 있습니다.

```powershell
python -m kana_trainer --ask "し는 어떻게 읽어?"
python -m kana_trainer --ask "ねこ 뜻 알려줘"
python -m kana_trainer --ask "오늘 단어 뜻 정답률 알려줘"
```

읽기, 뜻, 조사 설명, 등록 예문, 헷갈리는 문자 비교, 오답, 기간별 통계, 해금 상태를 지원합니다. 예를 들어 `は 조사 설명`, `シ와 ツ 차이`, `이번 주 히라가나 오답 5개`, `히라가나 열린 레벨 알려줘`를 사용할 수 있습니다. 오늘·이번 주·지난주·이번 달과 `2026-10-01부터 2026-10-08까지` 같은 날짜 구간은 PC의 로컬 시각을 기준으로 합니다. 주는 월요일부터 시작하며 마지막 날짜를 포함합니다.

질문은 DB를 읽기만 합니다. 답변에 조회 근거를 표시하며, 없는 내용이나 모호한 대상은 다시 질문하도록 안내합니다. 한 질문에 한 가지 요청을 넣습니다. 기록은 기간·문자 종류·답안 유형 등으로 조회하며, 특정 문자나 단어 한 개의 기록 조회는 지원하지 않습니다. 조회 개수는 오답·예문에만 지정하며, 해금 상태는 문자 체계별 전체 기록을 기준으로 확인합니다. 등록하지 않은 예문 생성이나 자유 번역은 지원하지 않습니다.

기본 규칙만으로도 사용할 수 있습니다. 더 다양한 표현을 인식하려면 로컬 모델을 설치합니다. 앱 실행 중에는 다운로드하지 않습니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-semantic.txt
.\.venv\Scripts\python.exe scripts/install_semantic_model.py
.\.venv\Scripts\python.exe -m kana_trainer --gui
```

설치 도구만 Hugging Face에 접속하며 약 135 MB를 내려받아 SHA-256을 확인합니다. 설치 후 질의는 오프라인에서 처리합니다. 모델 파일이 없거나 추론에 실패하면 규칙 처리로 돌아갑니다. 배포 exe에는 추론 라이브러리가 들어 있지만 모델 파일은 별도입니다. 설치한 모델 폴더를 다른 PC에 복사해 사용할 수도 있습니다.

| 설정 | 기본값 |
|---|---|
| 모델 디렉터리 | 사용자 홈의 `.kana-trainer/models/multilingual-e5-small` |
| 모델 경로 환경변수 | `KANA_TRAINER_MODEL_DIR` |
| 의도 설정 | `config/nlp.ko.json` |

모델은 MIT 라이선스의 [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small)을 사용합니다. [Xenova ONNX 변환본](https://huggingface.co/Xenova/multilingual-e5-small/tree/main/onnx)의 revision `761b726dd34fb83930e26aab4e9ac3899aa1fa78`에 고정합니다. 내려받는 파일과 SHA-256은 [설치 도구](scripts/install_semantic_model.py)에 있습니다. 모델은 의도만 분류하고, 답변은 정해진 DB 조회로 구성합니다.

실제 모델의 독립 평가 40문장에서는 지원 의도 25개 중 23개를 맞혔고 미지원 9개를 모두 거절했습니다. 일부 표현은 보수적인 판정 때문에 재질문이 필요합니다. 다음 명령으로 평가를 재현합니다.

```powershell
.\.venv\Scripts\python.exe scripts/evaluate_nlp.py
```

## 저장되는 데이터.

콘텐츠와 새 오답·모든 제출 답안·완료 세션은 사용자 홈의 `.kana-trainer/learning.db`에 저장합니다. GUI 설정은 기존 JSON을 유지합니다.

| 데이터 | 기본 경로 | 환경변수 |
|---|---|---|
| 학습 DB | `.kana-trainer/learning.db` | `KANA_TRAINER_DB_PATH` |
| 이전할 기존 오답 | `.kana-trainer/wrong-answers.json` | `KANA_TRAINER_WRONG_PATH` |
| 이전할 기존 학습 기록 | `.kana-trainer/study-history.json` | `KANA_TRAINER_HISTORY_PATH` |
| GUI 설정 | `.kana-trainer/settings.json` | 없음 |

첫 실행에서 기존 JSON을 검증하고 DB로 한 번 이전합니다. 원본은 보존하고 `.bak` 백업을 만듭니다. 기존 백업의 내용이 다르면 `.bak.1`처럼 별도 파일을 사용합니다. 손상된 JSON은 오류로 안내하며 빈 기록으로 대체하지 않습니다. 이전 후 새 기록은 DB에만 저장하므로 JSON은 최신 기록의 백업이 아닙니다.

백업하려면 앱을 완전히 닫고 `learning.db`를 별도 위치에 복사합니다. 복구하려면 앱을 닫고 현재 DB를 따로 보관한 다음 백업 DB를 원래 위치에 복사합니다. 기존 JSON으로 새 DB를 만들려면 원본 또는 `.bak`을 이전 원본 경로에 준비하고 `KANA_TRAINER_DB_PATH`를 새 파일 경로로 지정합니다. 이미 이전한 DB에서는 JSON을 다시 읽지 않습니다.

기존 오답에는 날짜가 없어 전체 누적 조회에만 포함합니다. 기간별 오답에는 새 답안만 포함하며 응답에서 이 한계를 안내합니다. 기존 세션 정답률은 정답 수/출제 수를 유지하고, 실제 제출 답안 정답률은 정답 제출 수/전체 제출 수로 따로 제공합니다. 중단한 퀴즈의 제출 답안도 보존하지만 완료 세션에는 포함하지 않습니다. 뜻·읽기·조사 답안은 구분하며 뜻 오답을 로마자 복습에 넣지 않습니다. 오답 초기화는 복습 대상을 비우고 제출 답안 통계와 학습 세션은 보존합니다.

## GUI 참고

GUI에서는 글자 크기와 창 상태를 저장합니다.

- `A-`: 글자 크기 줄이기.
- `A+`: 글자 크기 키우기.
- `Ctrl+마우스 휠`: 글자 크기 조절.

표시 폰트는 `나눔고딕`, `NanumGothic`, `Nanum Gothic`, `Yu Gothic UI`, `Meiryo`, `Yu Gothic`, `MS Gothic` 순서로 사용할 수 있는 폰트를 자동 선택합니다.

## CLI 참고

CLI 대화형 메뉴에서는 터미널 글자 크기 변경 시 입력 줄과 기존 출력이 겹치는 현상을 줄이기 위해 화면을 자동으로 정리합니다.
이 동작을 끄려면 아래 환경변수를 설정합니다.

```powershell
$env:KANA_TRAINER_NO_CLEAR = "1"
python -m kana_trainer
```

## Windows exe 빌드

PyInstaller로 GUI 실행 파일을 만들 수 있습니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-build.txt
.\.venv\Scripts\python.exe -m PyInstaller --clean --noconfirm kana-trainer.spec
```

빌드 결과는 `dist/KanaTrainer.exe`에 생성됩니다.
`일본어.md`와 의도 설정은 실행 파일에 포함합니다. DB·GUI 설정·별도 모델은 사용자 홈의 `.kana-trainer`에서 읽습니다. Windows 빌드에는 최신 Microsoft Visual C++ 런타임이 필요합니다.

## 변경 내역

현재 버전은 `0.4.0`입니다.
이번 버전은 SQLite 학습 기록과 자연어 질의응답을 추가합니다. 검증 환경과 제한은 [현재 상태](docs/current-state.md)에 기록합니다.

전체 변경 내역은 [CHANGELOG.md](CHANGELOG.md)를 확인하세요.

## 라이선스

프로젝트 코드는 MIT License로 배포됩니다. 합성 음원은 [별도 표시 조건](web/public/audio/credits.txt)을 따릅니다.
자세한 내용은 [LICENSE](LICENSE)를 확인하세요.
