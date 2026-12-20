// 웹 빌드가 기존 EXE 폴더를 보존하고 Pages 하위 경로에서 정적 파일을 연결하는지 검사한다.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { build, resolveConfig } from 'vite';

test('웹 출력 경로를 Windows EXE와 분리한다', async () => {
  const config = await resolveConfig({}, 'build');
  assert.equal(resolve(config.root, config.build.outDir), resolve('web/dist'));
});

test('Pages 하위 경로의 스타일 파일이 빌드 결과에 포함된다', async () => {
  const { output } = await build({ logLevel: 'error', build: { write: false } });
  const html = output.find(file => file.fileName === 'index.html').source;
  const link = html.match(/href="\/kana-trainer\/([^"]+\.css)"/);
  assert.ok(link, 'Pages 하위 경로를 가리키는 CSS 링크가 필요합니다.');
  assert.ok(output.some(file => file.fileName === link[1]));
});

test('웹 배포본에 DB 읽기 모듈이 포함되고 개인 기록이 없다', async () => {
  const { output } = await build({ logLevel: 'error', build: { write: false } });
  assert.ok(output.some(file => file.fileName.endsWith('.wasm')));
  assert.ok(!output.some(file => /\.(db|pem|key|onnx)$|wrong-answers|study-history/.test(file.fileName)));
});
