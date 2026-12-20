# ![Kana Trainer · Hiragana · Katakana · Kanji · JLPT N5 and N4](docs/media/banner.svg)

[한국어](README.md) · **English**　/　[Quick start](#quick-start) · [Three ways to practice](#three-ways-to-practice) · [Progress](#progress) · [Verification](#verification) · [Guide in Korean](docs/usage.md)

[![Start learning](docs/media/launch-en.svg)](https://nowjdev.github.io/kana-trainer/)

**You got `こ` and `く` right but missed `う`. Can you practice just that one character?** Kana Trainer keeps a list of missed readings so you can do exactly that. Practice kana, everyday conversations, kanji and JLPT N5 or N4 material in your browser. No account or Japanese keyboard is required.

**The app interface and explanations are in Korean.** This guide includes the Korean labels you’ll see on screen.

[![The home screen shows two correct answers out of three and one reading to review, う.](docs/media/hero.webp)](docs/media/hero-full.webp)

The learner stopped after three answers. Today’s accuracy is 66.7%. Select **1문제 복습** to try `う` again. [View in dark mode](docs/media/night.webp).

## Three ways to practice

| Read kana | Answer in context | Type a kanji reading |
| :---: | :---: | :---: |
| [![Typing ko for こ and ku for く](docs/media/read.gif)](docs/media/read-full.webp) | [![Answering a question about changing trains and checking the explanation](docs/media/talk.gif)](docs/media/talk-full.webp) | [![Entering まんねんひつ for 万年筆 on the kana pad](docs/media/pad.gif)](docs/media/pad-full.webp) |
| [Start with romaji](https://nowjdev.github.io/kana-trainer/) | [Choose a topic](https://nowjdev.github.io/kana-trainer/#course) | [Open unit 1](https://nowjdev.github.io/kana-trainer/#paths/kanji/k01) |

The GIFs show successive steps captured in Chrome. Select an image to inspect the result or the full keypad.

## Quick start

1. [Open the app](https://nowjdev.github.io/kana-trainer/) and choose **히라가나 → 바로 시작** (Hiragana → Start). If you see `こ`, type `ko` and press Enter. The first character varies.
2. Visit [오답 노트](https://nowjdev.github.io/kana-trainer/#wrong) to review mistakes. To compare similar characters, enter `シ와 ツ 차이` in [학습 질문](https://nowjdev.github.io/kana-trainer/#chat). The rule-based helper answers in Korean.
3. For the train example, open [일본어 확장 학습](https://nowjdev.github.io/kana-trainer/#course) and choose **맞춤 연습** (custom practice). Set the subject to **회화** (conversation), the topic to **교통·길찾기·여행** (transport and travel), and difficulty to **생활** (everyday). Select **회화 · 응답** to practice replies. The questions vary each time.

<details>
<summary>Controls and display settings</summary>

| Task | Control |
| --- | --- |
| Submit romaji | Enter or **확인** |
| Pick an answer | Tap a choice or press its number key |
| Stop a basic exercise | Press Esc or **그만하기**, then confirm |
| Match sounds | Choose **가나 매칭** and pair characters such as `あ` and `ア` |
| Change the display | In **설정**, adjust text size or choose system, light or dark mode |

</details>

### Run locally

The [hosted app](https://nowjdev.github.io/kana-trainer/) needs no installation. For development, we recommend [Node.js](https://nodejs.org/) 24. See [package.json](package.json) for supported versions.

On **Windows**, extract the [source ZIP](https://github.com/nowJDev/kana-trainer/archive/refs/heads/main.zip) and double-click [`start.bat`](start.bat). The first run downloads dependencies and opens the [local app](http://127.0.0.1:5174/kana-trainer/).

In a **terminal**, run the following commands. Press Ctrl+C to stop the server.

```sh
git clone https://github.com/nowJDev/kana-trainer.git
cd kana-trainer
npm ci
npm run dev
```

## Progress

```mermaid
flowchart TD
  A["Hiragana or Katakana"] -->|Pass Lv.4| B["Shared levels 5–10"]
  C["Available immediately"] --> D["Free and custom practice"]
  C --> E["Kanji · N5 · N4"]
  E --> F["First test in each track"]
```

| Track | Practice and progress |
| --- | --- |
| [Kana](https://nowjdev.github.io/kana-trainer/) | Practice basic characters, voicing marks, combinations and words. Score at least 16 out of 20 to advance in each script. |
| [Levels 5–10](https://nowjdev.github.io/kana-trainer/#course) | Pass level 4 in either script. Work through characters, words, grammar, reading, conversation and a mixed test. Finish all 20 questions per level with at least 16 correct. |
| [Kanji](https://nowjdev.github.io/kana-trainer/#paths/kanji) | Study 300 characters in 600 words across 15 units. Finish each 20-question unit test with at least 16 correct to unlock the next test. |
| [N5](https://nowjdev.github.io/kana-trainer/#paths/n5) · [N4](https://nowjdev.github.io/kana-trainer/#paths/n4) | Each track has 10 units covering characters, vocabulary, grammar and reading. The same rule applies as for kanji. Listening is available in free practice. |

**Does clearing a mistake unlock the next assessment?** A correct answer without hints in a new context clears that review item. To unlock the next assessment, you still need to pass the current one.

## Moving your records

Records stay in the current browser profile. Before changing devices or clearing site data, select **설정 → 전체 백업 저장** (Settings → Save full backup). On the new device, choose **설정 → 파일 선택** and compare the counts before confirming.

**Restoring a backup replaces the records it covers.** Version 3 covers all tracks. Version 2 replaces basic and expanded practice only. Version 1, legacy JSON and SQLite imports replace basic records only. Select all parts of a split backup together using **분할 백업 전체 선택**. Keep backups private. See the [migration guide in Korean](docs/usage.md#기록-옮기기).

## Verification

```sh
npm test
npm run build
npm run check:web
node scripts/check-course-path.mjs
node scripts/check-life.mjs
node scripts/check-paths.mjs
```

| Area | Coverage |
| --- | --- |
| [Expanded practice](docs/reviews/2026-12-20-life.md) | 7,503 questions across 33 formats, including 1,500 vocabulary entries, 300 particle sentences, 100 grammar patterns and 500 two-person scenes. |
| [Kanji, N5 and N4](docs/reviews/2026-12-20-paths.md) | Independent AI solving covered 3,200 written practice questions and 1,400 assessment questions across 35 units. |
| [Listening](docs/reviews/2026-12-20-audio.md) | 50 introductory clips and [20 each for N5 and N4](docs/reviews/2026-12-20-paths.md#대화-듣기). Synthesized audio loads on demand. |

The JLPT material is original practice content. It does not predict official results. The [review notes](docs/current-state.md) distinguish desktop browser checks from outstanding physical-device, screen reader and human language reviews.

## Documentation and licenses

- [User guide in Korean](docs/usage.md) · [Implementation notes](docs/current-state.md) · [GitHub Pages workflow](.github/workflows/pages.yml)
- [MIT license](LICENSE) · [Audio credits and terms](web/public/audio/credits.txt) · [Third-party libraries and fonts](web/public/licenses.txt)
