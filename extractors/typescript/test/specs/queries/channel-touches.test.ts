import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ChannelTouch } from '../../../src/snapshot/snapshot-model.ts';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/drafts.ts': `
const LOCALE_KEY = 'app.locale';
const draftKeyOf = (form: string, id: number) => \`app.\${form}.draft:\${id}\`;

export function readLocale() {
  return localStorage.getItem(LOCALE_KEY);
}

export function writeDraft(form: string, id: number, text: string) {
  const storageKey = draftKeyOf(form, id);

  localStorage.setItem(storageKey, text);
}

export function readStored(storageKey: string) {
  return localStorage.getItem(storageKey);
}

export function readDraft(form: string, id: number) {
  return readStored(draftKeyOf(form, id));
}

export function clearDrafts() {
  Object.keys(localStorage).forEach((key) => localStorage.removeItem(key));
}

export function rememberTab(id: number) {
  sessionStorage.setItem(\`tab:\${id}\`, 'open');
}
`,
  'src/sync.ts': `
import { readDraft } from './drafts';
import { useEventListener } from 'usehooks-ts';

export function sendDrafts() {
  readDraft('record', 1);
}

export function listenForReconnect() {
  window.addEventListener('online', sendDrafts);
  window.addEventListener('offline', () => sendDrafts());
  window.addEventListener('click', sendDrafts);
  document.addEventListener('visibilitychange', () => sendDrafts());
  window.addEventListener('draft-saved', sendDrafts);
}

export function announceSaved() {
  window.dispatchEvent(new CustomEvent('draft-saved'));
}

export function isOnline() {
  return navigator.onLine;
}

export function useReconnect() {
  useEventListener('online', () => sendDrafts());
}

export function startRetry() {
  setInterval(sendDrafts, 1000);
}
`,
});

const TOUCHES: ChannelTouch[] = SNAPSHOT.channel_touches ?? [];
const SEND = 'ts:src/sync.ts:sendDrafts';

function findTouches(from: string, channel?: string): ChannelTouch[] {
  return TOUCHES.filter((touch) => touch.from.endsWith(from) && (channel === undefined || touch.channel === channel));
}

describe('功能：用指令查報告', () => {
  describe('規則：前端讀寫瀏覽器儲存空間會記下來，key 會變動的部分寫成 `*`', () => {
    test('語系記成讀 `app.locale`，草稿記成寫 `app.*.draft:*`，分頁狀態記在 `sessionStorage`', () => {
      assert.deepEqual(findTouches(':readLocale').map((touch) => [touch.channel, touch.op, touch.key_source]), [['localStorage:app.locale', 'read', 'constant']]);
      assert.deepEqual(findTouches(':writeDraft').map((touch) => [touch.channel, touch.op, touch.key_source, touch.key_function]), [['localStorage:app.*.draft:*', 'write', 'key-function', 'ts:src/drafts.ts:draftKeyOf']]);
      assert.deepEqual(findTouches(':rememberTab').map((touch) => [touch.channel, touch.key_source]), [['sessionStorage:tab:*', 'template']]);
    });

    test('key 由呼叫的人傳進來，讀草稿的地方記得到完整的 key', () => {
      assert.deepEqual(findTouches(':readStored').map((touch) => [touch.channel, touch.key_source]), [['localStorage:*', 'parameter']]);
      assert.deepEqual(findTouches(':readDraft').map((touch) => [touch.channel, touch.op, touch.api, touch.via]), [['localStorage:app.*.draft:*', 'read', 'localStorage.getItem via readStored', 'ts:src/drafts.ts:readStored']]);
    });

    test('清草稿時跑過所有 key，記成掃描全部', () => {
      assert.ok(findTouches(':clearDrafts').some((touch) => touch.channel === 'localStorage:*' && touch.op === 'scan'));
    });
  });

  describe('規則：監聽連線狀態和自訂事件會記下來，也記下觸發後呼叫誰；點擊這類操作不記', () => {
    test('恢復連線和斷線時都呼叫送草稿，切換分頁另外歸類', () => {
      assert.deepEqual(findTouches(':listenForReconnect', 'event:online').map((touch) => [touch.kind, touch.handlers]), [['connectivity', [SEND]]]);
      assert.deepEqual(findTouches(':listenForReconnect', 'event:offline').map((touch) => touch.handlers), [[SEND]]);
      assert.deepEqual(findTouches(':listenForReconnect', 'event:visibilitychange').map((touch) => touch.kind), ['lifecycle']);
    });

    test('發出和監聽 `draft-saved` 的兩邊用同一個名稱', () => {
      assert.deepEqual(findTouches(':announceSaved').map((touch) => [touch.channel, touch.op, touch.kind]), [['event:draft-saved', 'emit', 'event']]);
      assert.deepEqual(findTouches(':listenForReconnect', 'event:draft-saved').map((touch) => touch.op), ['listen']);
    });

    test('監聽點擊不會記', () => {
      assert.equal(findTouches(':listenForReconnect', 'event:click').length, 0);
    });
  });

  describe('規則：檢查有沒有連線、用套件監聽、定時執行，也會記下來', () => {
    test('三種寫法各記一筆，後兩種都知道會呼叫送草稿', () => {
      assert.deepEqual(findTouches(':isOnline').map((touch) => [touch.channel, touch.op]), [['navigator.onLine', 'check']]);
      assert.deepEqual(findTouches(':useReconnect').map((touch) => [touch.channel, touch.key_source, touch.handlers]), [['event:online', 'library', [SEND]]]);
      assert.deepEqual(findTouches(':startRetry').map((touch) => [touch.channel, touch.kind, touch.handlers]), [['timer:interval', 'timer', [SEND]]]);
    });
  });
});
