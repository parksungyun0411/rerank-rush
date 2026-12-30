import test from 'node:test';
import assert from 'node:assert/strict';
import { play } from '../src/ui/sound.js';

test('소리를 여는 일이 거부돼도 처리하지 않은 오류가 남지 않는다', async () => {
  const value = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = { frequency: value, gain: value, connect: (next) => next, start() {}, stop() {} };
  let asked = 0;
  globalThis.window = {
    AudioContext: class {
      state = 'suspended';
      currentTime = 0;
      resume() { asked += 1; return Promise.reject(new Error('페이지를 떠남')); }
      createOscillator() { return node; }
      createGain() { return node; }
    },
  };
  const lost = [];
  const note = (error) => lost.push(error.message);
  process.on('unhandledRejection', note);
  play('pick');
  await new Promise((done) => { setTimeout(done, 5); });
  process.off('unhandledRejection', note);
  assert.ok(asked > 0);
  assert.deepEqual(lost, []);
});
