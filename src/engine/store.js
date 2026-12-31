/**
 * 탭 여러 개가 함께 쓰는 저장. 저장할 때마다 저장된 값을 다시 읽고, 이 탭이 바꾼 것만 그 위에 더한다.
 * 쓰지 못한 변경은 들고 있다가 다음 저장 때 다시 더한다. 저장이 막히거나 공간이 모자라도 이번 방문 동안은 남는다.
 * read 는 저장된 글자를 읽어 값을 주고, 읽을 수 없으면 null 을 준다.
 */
export function openStore(storage, key, read, first) {
  let unsaved = [];
  const store = {
    value: first,
    get failed() { return unsaved.length > 0; },
    refresh() {
      let saved = null;
      try { saved = read(storage.getItem(key)); } catch { /* 저장소가 막힌 브라우저 */ }
      if (saved) store.value = unsaved.reduce((value, change) => change(value), saved);
    },
    /** change 는 값을 받아 바뀐 새 값을 준다. 나중에 다시 부를 수 있으므로 화면의 상태를 읽지 않는다. */
    save(change) {
      store.refresh();
      store.value = change(store.value);
      unsaved.push(change);
      try {
        storage.setItem(key, JSON.stringify(store.value));
        unsaved = [];
      } catch { /* failed 로 알린다 */ }
    },
  };
  store.refresh();
  return store;
}
