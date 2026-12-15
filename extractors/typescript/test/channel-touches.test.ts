import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChannelTouch } from '../src/snapshot/snapshot-model.ts';
import { extractInlineProject } from './inline-snapshot.ts';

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

test('a literal key, a constant and a key function stored in a variable become key patterns', () => {
  assert.deepEqual(findTouches(':readLocale').map((touch) => [touch.channel, touch.op, touch.key_source]), [['localStorage:app.locale', 'read', 'constant']]);
  assert.deepEqual(findTouches(':writeDraft').map((touch) => [touch.channel, touch.op, touch.key_source, touch.key_function]), [['localStorage:app.*.draft:*', 'write', 'key-function', 'ts:src/drafts.ts:draftKeyOf']]);
  assert.deepEqual(findTouches(':rememberTab').map((touch) => [touch.channel, touch.key_source]), [['sessionStorage:tab:*', 'template']]);
});

test('a key passed in as a parameter is resolved at the call site', () => {
  assert.deepEqual(findTouches(':readStored').map((touch) => [touch.channel, touch.key_source]), [['localStorage:*', 'parameter']]);
  assert.deepEqual(findTouches(':readDraft').map((touch) => [touch.channel, touch.op, touch.api, touch.via]), [['localStorage:app.*.draft:*', 'read', 'localStorage.getItem via readStored', 'ts:src/drafts.ts:readStored']]);
});

test('enumerating the storage is a scan of every key', () => {
  assert.ok(findTouches(':clearDrafts').some((touch) => touch.channel === 'localStorage:*' && touch.op === 'scan'));
});

test('a connectivity listener records what it calls when the event fires', () => {
  assert.deepEqual(findTouches(':listenForReconnect', 'event:online').map((touch) => [touch.kind, touch.handlers]), [['connectivity', [SEND]]]);
  assert.deepEqual(findTouches(':listenForReconnect', 'event:offline').map((touch) => touch.handlers), [[SEND]]);
  assert.deepEqual(findTouches(':listenForReconnect', 'event:visibilitychange').map((touch) => touch.kind), ['lifecycle']);
});

test('interface events like click are not channels', () => {
  assert.equal(findTouches(':listenForReconnect', 'event:click').length, 0);
});

test('a custom event links its emitter and its listener by name', () => {
  assert.deepEqual(findTouches(':announceSaved').map((touch) => [touch.channel, touch.op, touch.kind]), [['event:draft-saved', 'emit', 'event']]);
  assert.deepEqual(findTouches(':listenForReconnect', 'event:draft-saved').map((touch) => touch.op), ['listen']);
});

test('reading navigator.onLine, a library listener and a timer are recorded', () => {
  assert.deepEqual(findTouches(':isOnline').map((touch) => [touch.channel, touch.op]), [['navigator.onLine', 'check']]);
  assert.deepEqual(findTouches(':useReconnect').map((touch) => [touch.channel, touch.key_source, touch.handlers]), [['event:online', 'library', [SEND]]]);
  assert.deepEqual(findTouches(':startRetry').map((touch) => [touch.channel, touch.kind, touch.handlers]), [['timer:interval', 'timer', [SEND]]]);
});
