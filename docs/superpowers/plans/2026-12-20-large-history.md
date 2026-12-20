# 대량 기록 성능 수정 계획

[설계](../specs/2026-12-20-large-history.md) 기준으로 결과 전환과 복원을 각각 검증한다.

## 1. 결과 탐색

- [x] `scripts/check-large-history.mjs`에서 결과 표시 시 완료 알림이 없고 2만 건에서 150ms 뒤 첫 입력이 누락되는지 재현한다.
- [x] `web/src/main.js`의 마지막 제출 이후 불필요한 전체 조회만 제거한다. `npm run build` 후 Chrome에서 같은 브라우저 검사를 통과하면 설계·계획과 함께 커밋한다.

## 2. 복원

- [x] `test/storage.test.js`에서 v1 업그레이드, 요청 수, 순서와 오답 경계, 중복과 취소를 검사한다. 기존 WebKit에서 4천 건 복원 제한 시간 초과를 확인한다.
- [x] `web/src/storage/db.js`의 복원은 묶음으로 기록하고 제출은 기존 행 단위를 유지한다. `web/src/main.js`에 복원 중 상태를 표시한다.
- [x] `npm test`, Python 회귀, 전체 빌드, 네 엔진에서 `scripts/check-web.mjs`와 `scripts/check-large-history.mjs`를 수행한다. 변경 검토와 문서 정리 후 커밋한다.

## 배포 후 확인

main 반영 및 푸시 후 Pages의 동일 해시와 첫 클릭, 복원 결과, 학습 흐름을 다시 검사한다.
