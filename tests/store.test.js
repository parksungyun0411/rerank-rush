import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/engine/store.js';

/** 브라우저의 저장소처럼 굴되, full 이면 읽기만 되는 저장소. */
function fakeStorage(text = null) {
  return {
    text,
    full: false,
    getItem() { return this.text; },
    setItem(key, value) {
      if (this.full) throw new Error('꽉 참');
      this.text = value;
    },
  };
}
const read = (text) => {
  try { return JSON.parse(text); } catch { return null; }
};
const open = (storage) => openStore(storage, 'k', read, { wins: [], sound: true });
const win = (id) => (v) => ({ ...v, wins: [...v.wins, id] });
const mute = (v) => ({ ...v, sound: false });

test('탭 두 개가 번갈아 저장해도 서로의 기록을 지우지 않는다', () => {
  const storage = fakeStorage();
  const [a, b] = [open(storage), open(storage)];
  a.save(win('a'));
  b.save(mute);
  a.save(win('b'));
  assert.deepEqual(read(storage.text), { wins: ['a', 'b'], sound: false });
  b.refresh();
  assert.deepEqual(b.value, a.value);
});

test('공간이 꽉 차 쓰기만 실패하면 이번 방문의 변화가 남고, 다시 써지면 한꺼번에 저장한다', () => {
  const storage = fakeStorage('{"wins":["old"],"sound":true}');
  const store = open(storage);
  storage.full = true;
  store.save(mute);
  store.save(win('a'));
  store.save(win('b'));
  assert.deepEqual(store.value, { wins: ['old', 'a', 'b'], sound: false });
  assert.equal(store.failed, true);
  storage.text = '{"wins":["old","other"],"sound":true}'; // 그사이 다른 탭이 저장했다
  store.refresh();
  assert.deepEqual(store.value, { wins: ['old', 'other', 'a', 'b'], sound: false });
  storage.full = false;
  store.save(win('c'));
  assert.equal(store.failed, false);
  assert.deepEqual(read(storage.text).wins, ['old', 'other', 'a', 'b', 'c']);
});

test('저장소가 없거나 저장된 값을 읽을 수 없으면 지금 값을 그대로 쓴다', () => {
  const none = open(null);
  none.save(mute);
  none.save(win('a'));
  assert.deepEqual(none.value, { wins: ['a'], sound: false });
  const storage = fakeStorage('{깨짐');
  const store = open(storage);
  store.save(win('a'));
  storage.text = '';
  store.save(win('b'));
  assert.deepEqual(read(storage.text).wins, ['a', 'b']);
});
