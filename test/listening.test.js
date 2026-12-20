// 각 듣기 유형의 독립 연습 분량과 검수된 파일·대본·정답 연결을 확인한다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { listening } from '../web/src/course/listening.js';

test('듣기는 유형별로 열 번 이상 겹치지 않게 풀 수 있고 정답과 대본은 제출 전 지문에 없다', () => {
  for (const type of ['L01', 'L02', 'L03', 'L04', 'L05']) {
    const items = listening.filter(q => q.type === type);
    assert.ok(new Set(items.map(q => q.group)).size >= 10, type);
    assert.ok(new Set(items.map(q => q.transcript)).size >= 10, type);
  }
  assert.equal(new Set(listening.map(q => q.id)).size, listening.length);
  for (const q of listening) {
    assert.equal(q.text, '', q.id);
    assert.ok(q.transcript && q.answer && q.prompt && q.explain, q.id);
    assert.ok(!q.prompt.includes(q.answer) && !q.prompt.includes(q.transcript), q.id);
    if (q.type === 'L03') {
      assert.equal(q.kind, 'input');
      assert.match(q.answer, /^[a-z]+$/);
      assert.deepEqual(q.options, []);
    } else {
      assert.equal(q.kind, 'choice');
      assert.equal(q.options.length, q.type === 'L04' ? 2 : 4);
      assert.equal(new Set(q.options).size, q.options.length);
      assert.ok(q.options.includes(q.answer), q.id);
      if (['L01', 'L04'].includes(q.type)) assert.equal(q.transcript, q.answer);
    }
  }
});

test('듣기 공개 폴더에는 목록에 연결된 음원과 이용 조건만 포함한다', () => {
  assert.ok(existsSync('web/public/audio/credits.txt'), '음성 이용 조건을 함께 배포해야 합니다.');
  const hash = createHash('sha256');
  const files = readdirSync('web/public/audio/v1').map(name => 'audio/v1/' + name);
  assert.deepEqual(files.sort(), listening.map(q => q.audio).sort());
  for (const q of listening) {
    assert.match(q.audio, /^audio\/v1\/[0-9]{3}\.mp3$/);
    const file = readFileSync('web/public/' + q.audio);
    assert.equal(file.toString('ascii', 0, 3), 'ID3');
    assert.ok(file.includes('https://creativecommons.org/licenses/by/3.0/'), q.id);
    hash.update(JSON.stringify([q.id, q.audio, q.transcript, q.answer]));
    hash.update(file);
  }
  // 검수표와 음성을 다시 대조한 뒤에만 승인 값을 갱신한다.
  assert.equal(hash.digest('hex'), '86888effcbd4946112f52cecf6a8b6b14ff86187bb3ecbcc8ade952e67d986b7');
});
