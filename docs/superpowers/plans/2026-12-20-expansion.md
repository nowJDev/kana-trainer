# 일본어 확장 학습 Implementation Plan

> **For agentic workers:** Use subagent-driven-development or executing-plans. 병렬 작업은 아래 경계 안에서 수행한다.

**Goal:** 기존 진도·질문·입력·이전과 독립적인 입문 과정과 검수 가능한 자료 구조를 제공한다.

**Architecture:** 기존 기본판은 진입점만 공유한다. 확장 문항과 목표별 일정, 회차, 저장 및 화면을 분리한다. 정적 자료와 음성은 사용할 때 읽는다.

**Tech Stack:** Vite, JavaScript 모듈, IndexedDB, node:test, Playwright.

**Spec:** [승인된 B안](../specs/2026-12-20-expansion-design.md).

## Global Constraints

원본 442항목과 기존 9종 조회를 보존한다. 자유 연습은 즉시, 공통 도전은 한쪽 Lv.4 16/20 이후다. 한자·JLPT는 연결 지점만 검증한다. 개인 기록과 질문은 외부에 전송하지 않는다. 승인되지 않은 음원은 숨긴다.

첫 공개에는 어휘 324개와 음성 50개를 포함한다. 장기 자료 규모와 실물 기기에서 추가 확인할 사항은 [검토 기록](../../reviews/2026-12-20-expansion.md)에 구분한다.

## Review Focus

- 동음과 동형 중복은 보기와 정답 모두에서 제거한다.
- 한쪽 Lv.4 복원 뒤 기본 기록 교체로 공통 진도를 잃지 않게 한다.
- 같은 목표를 다시 맞혀도 힌트 여부를 구분한다.
- 60초 만료와 마지막 저장이 겹쳐도 종료 결과는 하나다.
- 재생 실패·대본 공개 시 미제출을 오답으로 세지 않는다.

### 1. 출제 자료

- [x] `test/catalog.test.js`와 `test/listening.test.js`에서 문자~회화 28유형과 듣기 5유형, 단일 정답·중복·배열과 유형별 용량을 확인한다. `node --test test/catalog.test.js`에서 누락된 자료를 먼저 검출한다.
- [x] `web/src/course/catalog.js`와 자료 모듈에서 `catalog` 배열과 안정적인 목표·유형·표기·문맥 키를 제공한다. `web/src/course/listening.js`에서 검수된 `listening`을 연결한다. 제작 및 재생 검사를 통과한 자료만 공개한다.
- [x] 유형별 예와 분량을 대조하고 재검사 후 자료와 검사 코드를 커밋한다.

### 2. 확장 기록과 백업

- [x] `test/course-storage.test.js`에서 v2 DB 업그레이드 후 `assert.deepEqual(after.attempts,before.attempts)`, 첫 입장 기록 보존, 중복과 복원 충돌을 검사한다. `node --test test/course-storage.test.js`로 새 저장 함수 부재를 확인한다.
- [x] `web/src/storage/db.js`, `web/src/import/files.js` 및 확장 검증 모듈에서 v3 저장과 v2 전체 백업·분할을 구현한다. 기본 백업 호환을 보존한다. `web/src/storage/course-db.js`에서 확장 이력을 별도 조회한다.
- [x] 기존 저장 테스트와 함께 실행해 모두 통과하면 호환 변경을 커밋한다.

### 3. 출제와 일정

- [x] `test/course.test.js`에서 단계별 20개와 `assert.equal(pass(15),false)`에 해당하는 경계, 1천 시드, 힌트와 복습일, 가상 과정 연결을 검증한다. `node --test test/course.test.js`로 새 엔진이 없는 실패를 확인한다.
- [x] `web/src/course/engine.js`에서 `select(pool, options, state)`, `grade(q,value)`, `analyze(history,day)`로 조합·정답·일정을 분리한다. 독립 목표와 문맥의 중복을 검사한다.
- [x] `web/src/course/paths.js`와 `test/course-paths.test.js`에서 가상 과정과 기존 목표 연결을 확인한다. 재현성과 복습 결과를 검증하고 엔진과 단위 검사를 커밋한다.

### 4. 화면과 통합

- [x] `scripts/check-course.mjs`에서 기본 홈, 자유 연습, 반복 클릭, 입력, 종료, 복습, 듣기 대체, 백업 왕복을 검사한다. 기존판에서는 새 경로가 없어 실패한다.
- [x] `web/src/main.js`, `web/src/ui/views.js`, `web/src/course/`의 `app.js`, `screens.js`, `sound.js`, `style.css`에서 8방식, 내비게이션·기록·이전과 타이머를 연결한다. `web/src/chat/parse.js`에서 새 범위의 질문을 구분한다.
- [x] `npm test`, `npm run build`, `npm run check:web`, `node scripts/check-course.mjs`, `node scripts/check-large-history.mjs`, `node scripts/check-notebook.mjs`, `node scripts/check-course-path.mjs`의 179건 제출 대조, 브라우저별 회귀와 화면 점검 뒤 화면 변경을 커밋한다.

### 5. 검토와 배포

- [x] 변경 전체와 승인 설계 V01~V12를 대조한다. `docs/current-state.md`, `docs/design-progress-checklist.md`, `docs/reviews/2026-12-20-expansion.md`에 검증 결과와 남은 범위를 기록한다.
## 배포 절차

`git diff --check` 후 문서 및 남은 관련 변경을 검증·커밋한다. main과 최신 원격을 확인하고 일반 푸시 후 Pages 실행 결과와 공개 경로에서 복습·정적 자료·새 회차를 재검사한다.
