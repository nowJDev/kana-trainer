# ![Kana Trainer · 히라가나 · 가타카나 · 한자 · JLPT N5와 N4](docs/media/banner.svg)

**한국어** · [English](README.en.md)　/　[빠른 시작](#빠른-시작) · [세 가지 연습](#세-가지-연습) · [학습 진도](#학습-진도) · [검증](#검증) · [사용 가이드](docs/usage.md)

[![바로 학습하기](docs/media/launch-ko.svg)](https://nowjdev.github.io/kana-trainer/)

**`こ`와 `く`는 읽었는데 `う`에서 막혔다면, 세 글자를 다시 풀어야 할까요?** Kana Trainer에서는 틀린 글자만 골라 복습할 수 있습니다. 가입이나 일본어 키보드 없이 브라우저에서 가나를 읽고, 생활 회화와 한자, JLPT N5·N4까지 연습하세요.

[![세 문제 중 두 문제를 맞힌 오늘의 학습 화면. 오답 노트에 う 한 글자가 남아 있다.](docs/media/hero.webp)](docs/media/hero-full.webp)

세 문제 중 두 문제를 맞히고 멈춘 화면입니다. 오늘의 제출 정답률은 66.7%입니다. **1문제 복습**을 누르면 `う`만 다시 나옵니다. [다크 모드로 보기](docs/media/night.webp).

## 세 가지 연습

| 가나 읽기 | 생활 회화 | 한자 읽기 |
| :---: | :---: | :---: |
| [![こ에 ko, く에 ku를 입력해 맞히는 과정](docs/media/read.gif)](docs/media/read-full.webp) | [![열차를 갈아타야 하는지 묻는 말에 답하고 한국어 해설을 확인하는 과정](docs/media/talk.gif)](docs/media/talk-full.webp) | [![가나 입력판에서 万年筆을 まんねんひつ로 입력하고 뜻을 확인하는 과정](docs/media/pad.gif)](docs/media/pad-full.webp) |
| [로마자로 답하기](docs/usage.md#가나-읽기) | [열차에서 대답하기](docs/usage.md#생활-회화) | [가나 입력판 쓰기](docs/usage.md#한자-읽기) |

Chrome에서 실제로 푼 문제를 단계별로 캡처해 GIF로 묶었습니다. 그림을 누르면 정답 해설이나 입력판을 큰 화면으로 볼 수 있습니다.

## 빠른 시작

1. [학습 화면](https://nowjdev.github.io/kana-trainer/)에서 **히라가나 → 바로 시작**을 누르세요. `こ`가 나오면 `ko`를 입력하고 **Enter**를 누릅니다. 첫 글자는 매번 달라질 수 있습니다.
2. 틀린 글자는 [오답 노트](https://nowjdev.github.io/kana-trainer/#wrong)에서 확인하세요. 비슷한 글자가 자꾸 헷갈리면 [학습 질문](https://nowjdev.github.io/kana-trainer/#chat)에 `シ와 ツ 차이`를 입력해 보세요.
3. 여행 회화가 목표라면 [일본어 확장 학습](https://nowjdev.github.io/kana-trainer/#course)에서 **맞춤 연습 → 회화 → 교통·길찾기·여행 → 생활**을 선택하세요. 가나 단계를 먼저 통과할 필요가 없습니다.

<details>
<summary>기본 학습 조작법과 화면 설정을 봅니다.</summary>

| 하고 싶은 일 | 조작 |
| --- | --- |
| 로마자 답안 제출 | `Enter` 또는 **확인** |
| 보기 선택 | 버튼 또는 보기에 표시된 숫자 키 |
| 연습 중단 | `Esc` 또는 **그만하기**를 누른 뒤 확인 |
| 같은 소리 찾기 | **유형별 연습 → 가나 매칭**에서 `あ`와 `ア`처럼 짝을 고르기 |
| 테마와 글자 크기 변경 | **설정**에서 기기 설정·라이트·다크와 글자 크기 선택 |

</details>

### 로컬에서 실행

공개 웹 앱은 설치 없이 이용할 수 있습니다. 직접 실행하려면 [Node.js](https://nodejs.org/) 24를 권장합니다. 지원 범위는 [package.json](package.json)에 있습니다.

**Windows**에서는 [소스 ZIP](https://github.com/nowJDev/kana-trainer/archive/refs/heads/main.zip)을 풀고 [`start.bat`](start.bat)을 더블클릭하세요. 처음에는 인터넷으로 의존성을 설치한 뒤 [로컬 앱](http://127.0.0.1:5174/kana-trainer/)을 엽니다.

**터미널**에서는 다음 명령을 실행하세요. 서버를 중지할 때는 `Ctrl+C`를 누릅니다.

```sh
git clone https://github.com/nowJDev/kana-trainer.git
cd kana-trainer
npm ci
npm run dev
```

## 학습 진도

히라가나와 가타카나 중 한쪽만 Lv.4를 통과해도 공통 도전이 열립니다. 한자·N5·N4는 각각 진도를 따로 저장합니다.

```mermaid
flowchart TD
  A["히라가나 또는 가타카나"] -->|Lv.4 통과| B["공통 도전 Lv.5~10"]
  C["첫날부터 시작"] --> D["자유·맞춤 연습"]
  C --> E["한자 · N5 · N4"]
  E --> F["각 과정의 첫 단원 평가"]
```

| 과정 | 연습과 통과 조건 |
| --- | --- |
| [가나 읽기](https://nowjdev.github.io/kana-trainer/) | 기본 글자, 탁음·반탁음, 작은 글자 조합, 단어 뜻 순으로 연습합니다. 각 단계에서 20문제 중 16개 이상 맞히면 됩니다. |
| [공통 도전](https://nowjdev.github.io/kana-trainer/#course) | 문자 구별부터 단어, 문법, 독해, 회화, 종합까지 이어집니다. 단계마다 20문제를 끝까지 풀고 16개 이상 맞히세요. |
| [생활 한자](https://nowjdev.github.io/kana-trainer/#paths/kanji) | 15단원에서 한자 300자와 단어 600개의 읽기·뜻·표기·가나 입력을 연습합니다. 단원 평가 20문제를 모두 제출하고 16개 이상 맞히면 다음 평가가 열립니다. |
| [N5](https://nowjdev.github.io/kana-trainer/#paths/n5) · [N4](https://nowjdev.github.io/kana-trainer/#paths/n4) | 각 10단원에서 문자·어휘·문법·독해를 평가합니다. 통과 기준은 한자와 같습니다. 급수별 대화 듣기는 자유 연습에서만 제공합니다. |

**오답을 해결하면 단원도 통과할까요?** 평가에서 놓친 내용을 다른 문맥의 연습 문제로 다시 만납니다. 도움 없이 맞히면 오답이 해결됩니다. 다음 단원 평가를 열려면 해당 평가에 다시 도전해 통과하세요.

## 기록 옮기기

기록은 현재 브라우저에 저장됩니다. 기기를 바꾸거나 사이트 데이터를 지우기 전에 **설정 → 전체 백업 저장**을 누르세요. 새 브라우저에서는 **설정 → 파일 선택**으로 백업을 열고 교체 전후 수치를 확인합니다.

**전체 백업을 복원하면 기존 기록이 교체됩니다.** [백업별 교체 범위와 이전 기록 가져오기](docs/usage.md#기록-옮기기)에서 분할 백업, SQLite, 구형 JSON을 구분해 확인하세요.

## 검증

```sh
npm test
npm run build
npm run check:web
node scripts/check-course-path.mjs
node scripts/check-life.mjs
node scripts/check-paths.mjs
```

| 확인 대상 | 검증한 내용 |
| --- | --- |
| [일본어 확장 학습](docs/reviews/2026-12-20-life.md) | 33유형 7,503문항. 어휘 1,500개, 조사 300문장, 문형 100개, 두 사람의 대화 500장면을 포함합니다. |
| [한자·N5·N4](docs/reviews/2026-12-20-paths.md) | 35단원에서 문자 연습 3,200문항과 평가 1,400문항을 AI가 독립적으로 풀어 답을 대조했습니다. |
| [듣기](docs/reviews/2026-12-20-audio.md) | 입문 50개와 [N5·N4 각 20개](docs/reviews/2026-12-20-paths.md#대화-듣기)는 합성 음원입니다. 재생할 때 해당 파일만 불러옵니다. |

JLPT 과정은 자체 학습 자료이며 공식 기출이나 합격 예측을 제공하지 않습니다. [검증 기록](docs/current-state.md)에서 브라우저 테스트와 실제 기기·화면 낭독기·사람 감수의 확인 범위를 구분했습니다.

## 문서와 라이선스

- [상세 사용 가이드](docs/usage.md) · [구현 및 검증 상태](docs/current-state.md) · [GitHub Pages 배포](.github/workflows/pages.yml)
- [소스 코드 MIT 라이선스](LICENSE) · [합성 음원 이용 조건](web/public/audio/credits.txt) · [외부 라이브러리와 글꼴](web/public/licenses.txt)
