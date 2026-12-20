# 설계 진행 체크리스트.

## C안 생활 한자와 급수별 학습.

- [x] [설계](superpowers/specs/2026-12-20-paths-design.md)와 [구현 계획](superpowers/plans/2026-12-20-paths.md)에 따른 독립 진도 및 가나 입력.
- [x] 35단원·70세트와 다른 문맥의 연습 연결, [원고별 독립 검수](reviews/2026-12-20-paths.csv).
- [x] 이전 버전 이력과 전체 v3의 원자적 복원, 복구용 빌드와 [회귀 검사](reviews/2026-12-20-paths.md).

## B안 생활 학습 장기 목표.

- [x] [생활 학습 설계](superpowers/specs/2026-12-20-life-design.md)와 [구현 계획](superpowers/plans/2026-12-20-life.md), 주제·난이도 120칸의 [공개 장부](reviews/2026-12-20-life.csv) 대조.
- [x] 어휘 1,500개, 조사 300문장, 문형 100개와 회화 500장면에 대한 AI 독립 풀이와 자동 검사.
- [x] 자유·맞춤, 재도전, 이전 기록과 저장 충돌, 고정 과정 시드 비교 및 [브라우저 검증](reviews/2026-12-20-life.md).

## 일본어 확장 학습 첫 공개판.

- [x] [B안 설계](superpowers/specs/2026-12-20-expansion-design.md)와 [구현 계획](superpowers/plans/2026-12-20-expansion.md) 작성.
- [x] 33유형과 8가지 방식, 공통 Lv.5~10, 복습 및 [듣기 50문항](reviews/2026-12-20-audio.md) 연결.
- [x] 기존 기록 보존, 전체 백업 복원, 가상 후속 과정 연결과 [브라우저 회귀 검사](reviews/2026-12-20-expansion.md).

## 공개 기준과 미검증 항목.

사용자 결정에 따라 이번 공개는 Chrome·Edge·Firefox·WebKit 브라우저 검증을 기준으로 한다. 설계 V09 중 실물 iOS·Android의 가상 키보드와 화면 낭독기를 포함한 보조기술은 기본 학습 노트와 확장 화면 모두 미검증이다. 이 항목은 추후 실물 스마트폰에서 별도 확인이 필요하다. 원어민 청취 검수도 남아 있다. 생활 자료의 사람 감수는 받지 않았다. C안의 검증 범위는 [단원 검토 기록](reviews/2026-12-20-paths.md)에 따로 기록했다.

## 웹 학습 노트와 다크 모드.

- [x] [학습 노트 설계](superpowers/specs/2026-12-20-notebook-design.md)와 [구현 계획](superpowers/plans/2026-12-20-notebook.md) 작성.
- [x] 양 테마 및 기기 설정, 홈·레벨·집중 풀이·결과·기록·자료·질문·설정 통합.
- [x] [브라우저 검증](reviews/2026-12-20-notebook.md)과 교체 충돌·초점·탐색 회귀 검사.
실물 스마트폰 검증은 위 미검증 항목에 이월했다.

## 웹 전환 환경과 상세 설계.

- [x] 기존 Windows 앱과 분리한 Vite 환경, Pages 경로 빌드와 개발·미리보기 화면 검증.
- [x] 메뉴·진도·이전·질문·출시 기준을 담은 [웹 상세 설계 검토안](superpowers/specs/2026-12-20-web-transition-design.md) 작성과 구현 관점 검토.

- [x] 기본판 게임·학습 기록·질문·백업 복원과 반응형 UI 연결.
- [x] 네 브라우저의 통합 검사와 Pages 빌드 구성.

- [x] 대량 기록 복원, 결과 직후 입력, 기존 저장소 업그레이드와 [회귀 검증](reviews/2026-12-20-large-history.md).

[환경 검토 기록](reviews/2026-12-20-web-environment.md)과 [기본판 검토 기록](reviews/2026-12-20-web.md)에 기기별 확인 범위를 구분했다. 고급 모델은 별도로 검증한다.

## 웹 전용 저장소 정리.

- [x] Windows 앱·빌드·전용 테스트를 [당시 소스](https://github.com/nowJDev/kana-trainer/tree/1544ac08e0b841e747868ffb9b4169899386775d)와 대조하고 [기존 검토 기록](https://github.com/nowJDev/kana-trainer/blob/8a055373241085db16f6f588e2519608ef25b721/docs/design-progress-checklist.md)을 연결했다.
- [x] 웹 테스트 145건, Chrome에서 합성 SQLite 복사본을 통한 기록 복원·레벨 해금과 생활 학습·단원 검사를 통과했다. 정리 전후 운영 빌드 147개 파일의 경로와 내용이 일치했다.
