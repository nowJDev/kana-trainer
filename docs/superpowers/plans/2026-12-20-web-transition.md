# Kana Trainer 웹 기본판 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Windows v0.4.0의 학습 결과와 기록을 브라우저에서 이어가도록 웹 기본판을 출시한다.

**Architecture:** 정적 자료와 순수 함수에 UI를 연결한다. IndexedDB를 사용하고 SQLite 가져오기만 별도 작업 스레드로 분리한다.

**Tech Stack:** Node 24, Vite 8.4.4, ES 모듈, IndexedDB, sql.js, Node Test, Playwright, Pages.

**Spec:** [승인 설계](../specs/2026-12-20-web-transition-design.md).

## Global Constraints

기준선은 `2ff5a60`이다. 원본 Python 앱과 개인 DB를 보존한다. 기존 11개 메뉴, 80% 해금, 목숨 3개, 20·10문항과 9종 질문을 유지한다. 고급 인식은 별도 검증 후 추가한다. 사용자는 구현, 검증, main 반영과 공개 배포를 승인했다.

## Review Focus

- 동음 문자와 허용 답이 겹치면 오답 후보에서 제외한다.
- 중복 제출과 복원 직전 다른 탭의 변경을 구분한다.
- 기존 기록이 있을 때 단일 구형 JSON으로 교체할 수 없다.
- 날짜 없는 오답은 기간 조회에서 제외한다.
- 모바일 입력기 조합과 중단 시 유령 세션을 만들지 않는다.

## Interfaces

ES modules. web/src/data/content.json contains {items,relations,patterns?} using original LearningDatabase.items() and .relations() snake_case keys, payload decoded. Use import data from '../data/content.json' with { type: 'json' }; Node24. Snapshot {sessions,attempts,legacyWrong,wrongClearedAttemptId,generation,revision} integer generation/revision. attempt={attemptId (auto),submissionId,runId,number (1-based),itemId (nullable),symbol,expected,answer,isCorrect (bool),questionKind,script,mode,createdAt (local YYYY-MM-DDTHH:mm:ss),offset (optional number)}. session={sessionId(auto),runId,title,mode,script,correct,questions,createdAt}. legacyWrong={legacyId,itemId,symbol,expected,count,lastAnswer,questionKind,script}. script hiragana/katakana/''. web/src/core/stats.js exports unlocked(sessions,script) number, wrongRows(snapshot,{script,kind,questionKind,start,end,limit}={}) returns array {symbol,expected,count,lastAnswer,questionKind,legacyCount,...} start/end local YYYY-MM-DD half-open, no limit by default; summary(sessions,attempts) => {correct,questions,submittedCorrect,submitted,sessionAccuracy,attemptAccuracy} null if no denominator, accuracy in %. web/src/chat/ask.js exports ask(message,snapshotOrNull,{today,contextItemId}={}) synchronous response {code,answer,intent,sources:[{label,...}],suggestions:string[],data,match_source}, today local date string. web/src/storage/db.js exports async openStore() => {snapshot(),submit(attempt,sessionOrNull,generation),clearWrong(generation,revision),restore(parsed,generation,revision),close()} (async methods except close; refresh snapshot after mutation); web/src/import/files.js exports async parseFiles(filesArray) => {snapshot,fingerprint,kind ('legacy'|'sqlite'|'backup'),partial (single legacy),warnings:string[]}, exportBackup(snapshot) => JSON string. web/src/core/quiz.js exports prepare(kind,script,level,snapshot,rng=Math.random) => {kind,mode,title,script,level,questions,lives (number or null)}, kind romaji (Lv.4 word),choice,matching,particle,confusing,review,example. question {prompt,hint,after,choices:string[] or null,symbol,expected,questionKind,itemId,script}; grade(question,answerStringOrChoiceNumberString) => {isCorrect,answer,correctLabel}; progress({correct,streak,bestStreak,lives},isCorrect) => updated counts. All HTML escaped in UI.

### Task 1: 자료·게임·집계

**Files:** web/src/data/content.json, web/src/core/quiz.js, web/src/core/stats.js, test/quiz.test.js.

**Interfaces:** 위 공통 계약에서 prepare, grade, progress, unlocked, wrongRows, summary와 content를 사용한다.

- [ ] 먼저 실패 사례를 추가한다. `assert.equal(unlocked([{mode:"romaji:hiragana:level1",correct:16,questions:20}],"hiragana"),2)`.
- [ ] `node --test test/quiz.test.js`에서 기능 부재로 실패하는지 확인한다.
- [ ] 콘텐츠 442건·관계 10건, 중복과 동음 선택지 제거, 허용 입력, 목숨, 해금과 두 분모를 검증한다.
- [ ] `node --test test/quiz.test.js` 성공과 관련 화면을 확인하고 전체 회귀에서 누락을 검사한다.
- [ ] 검증 후 관련 파일을 묶어 “자료·게임·집계 구현” 단위로 커밋한다.

### Task 2: 브라우저 저장과 복원

**Files:** web/src/storage/db.js, web/src/import/files.js, web/src/import/sqlite.worker.js, test/storage.test.js, package.json, package-lock.json.

**Interfaces:** 위 공통 계약에서 openStore, parseFiles, exportBackup과 Snapshot를 사용한다.

- [ ] 먼저 실패 사례를 추가한다. `assert.equal((await store.snapshot()).attempts.length,1)`.
- [ ] `node --test test/storage.test.js`에서 기능 부재로 실패하는지 확인한다.
- [ ] 중복 제출, 강제 중단, 구 세대 충돌, 구 JSON과 SQLite 및 백업 왕복·롤백을 확인한다. sql.js와 fake-indexeddb는 각각 가져오기와 테스트에 사용한다.
- [ ] `node --test test/storage.test.js` 성공과 관련 화면을 확인하고 전체 회귀에서 누락을 검사한다.
- [ ] 검증 후 관련 파일을 묶어 “브라우저 저장과 복원 구현” 단위로 커밋한다.

### Task 3: 질문 9종

**Files:** web/src/chat/ask.js, test/chat.test.js.

**Interfaces:** 위 공통 계약에서 ask와 집계 함수를 사용한다.

- [ ] 먼저 실패 사례를 추가한다. `assert.equal(ask("は 읽기",null).code,"AMBIGUOUS")`.
- [ ] `node --test test/chat.test.js`에서 기능 부재로 실패하는지 확인한다.
- [ ] 원본 질문 예시와 미지원·복수 의도 거절, 날짜 경계, 두 가지 정답률·근거·제안과 저장 실패를 확인한다.
- [ ] `node --test test/chat.test.js` 성공과 관련 화면을 확인하고 전체 회귀에서 누락을 검사한다.
- [ ] 검증 후 관련 파일을 묶어 “질문 9종 구현” 단위로 커밋한다.

### Task 4: 화면 연결과 실제 사용

**Files:** web/index.html, web/style.css, web/src/main.js, web/src/ui/views.js, scripts/check-web.mjs.

**Interfaces:** 위 공통 계약에서 앞선 모듈의 공개 API와 해시 경로를 사용한다.

- [ ] 먼저 실패 사례를 추가한다. `await page.getByRole("heading",{name:"히라가나"}).waitFor()`.
- [ ] `npm run check:web`에서 기능 부재로 실패하는지 확인한다.
- [ ] 메뉴 1~11을 홈·연습·기록·자료·질문·설정에 연결한다. 키보드, 중단과 재시작, 가져오기 확인·실패, 모바일 화면을 Chrome에서 검사한다.
- [ ] `npm run check:web` 성공과 관련 화면을 확인하고 전체 회귀에서 누락을 검사한다.
- [ ] 검증 후 관련 파일을 묶어 “화면 연결과 실제 사용 구현” 단위로 커밋한다.

### Task 5: 빌드·문서·배포

**Files:** vite.config.js, .github/workflows/pages.yml, README.md, docs/current-state.md, docs/design-progress-checklist.md, docs/reviews/2026-12-20-web.md.

**Interfaces:** 위 공통 계약에서 web/dist와 Pages URL를 사용한다.

- [ ] 먼저 실패 사례를 추가한다. `assert.ok(output.some(f=>f.fileName.endsWith(".wasm")))`.
- [ ] `npm test && npm run build`에서 기능 부재로 실패하는지 확인한다.
- [ ] 배포 하위 경로, 라이선스, WASM, 개인 파일 제외를 확인한다. 전체 회귀와 검토 후 main 일반 푸시, Pages 게시와 실제 브라우저 점검을 수행한다.
- [ ] `npm test && npm run build` 성공과 관련 화면을 확인하고 전체 회귀에서 누락을 검사한다.
- [ ] 검증 후 관련 파일을 묶어 “빌드·문서·배포 구현” 단위로 커밋한다.

## 최종 확인

배포 전 `npm ci`, `npm test`, `npm run build`, `npm run check:web`, 격리 프로필의 Python 전체 테스트와 `git diff --check`를 수행한다. 문서에는 브라우저 에뮬레이션과 실기기 확인을 구별한다. 배포 후 원격 해시와 HTML·CSS·JS 요청, 실제 질문과 학습 기록을 검사한다.
