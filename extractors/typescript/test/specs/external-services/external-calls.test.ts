import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { extractInlineProject } from '../../inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/api.ts': `
import axios from 'axios';
import * as Sentry from '@sentry/react';
import { loadStripe } from '@stripe/stripe-js';
import { getStorage, ref, uploadBytes } from 'firebase/storage';
import { Storage } from '@google-cloud/storage';

const WEATHER_URL = 'https://api.weather.example.com/v1/forecast';
const client = axios.create({ baseURL: 'https://maps.example.com/api' });

export function loadWeather(city: string) {
  return fetch(\`\${WEATHER_URL}?city=\${city}\`);
}

export function loadPlace(id: string) {
  return client.get(\`/places/\${id}\`);
}

export function saveOrder(id: number) {
  return axios.put(\`/api/orders/\${id}\`, {});
}

export function loadHealth() {
  return fetch('http://localhost:5000/api/health');
}

export function report(error: unknown) {
  Sentry.captureException(error);
  Sentry.captureException(error);
}

export const startPayment = async () => loadStripe('pk_test_123');

export function uploadAvatar(file: Blob) {
  return uploadBytes(ref(getStorage(), 'avatars/me.png'), file);
}

export function openArchive() {
  return new Storage();
}

`,
  'src/local.ts': `
const Sentry = { captureException: (error: unknown) => error };

function loadStripe(key: string) {
  return key;
}

export function reportLocally(error: unknown) {
  Sentry.captureException(error);

  return loadStripe('pk_test_local');
}
`,
});

function describeExternalCalls(fromSuffix: string): string[] {
  return SNAPSHOT.external_calls.filter((call) => call.from.endsWith(fromSuffix)).map((call) => `${call.service} ${call.kind} ${call.target} ${call.heuristic}`);
}

function describeRequests(fromSuffix: string): string[] {
  return SNAPSHOT.outbound_requests.filter((request) => request.from.endsWith(fromSuffix)).map((request) => (request.protocol === 'http' ? `${request.method} ${request.path}` : request.operation));
}

describe('功能：找出外部服務', () => {
  describe('規則：前端寫死主機的請求會列成外部服務，打自己後端的不列', () => {
    test('查天氣列出主機，網址不含查詢字串，也留一份給後端比對', () => {
      assert.deepEqual(describeExternalCalls(':loadWeather'), ['api.weather.example.com http GET https://api.weather.example.com/v1/forecast false']);
      assert.deepEqual(describeRequests(':loadWeather'), ['GET /v1/forecast']);
    });

    test('`axios` 設了地圖服務的位址，兩邊各有一筆，路徑相同', () => {
      assert.deepEqual(describeExternalCalls(':loadPlace'), ['maps.example.com http GET https://maps.example.com/api/places/* false']);
      assert.deepEqual(describeRequests(':loadPlace'), ['GET /api/places/*']);
    });

    test('`/api/orders` 這種相對路徑不算外部服務', () => {
      assert.deepEqual(describeExternalCalls(':saveOrder'), []);
      assert.deepEqual(describeRequests(':saveOrder'), ['PUT /api/orders/*']);
    });

    test('`localhost` 不算外部服務', () => {
      assert.deepEqual(describeExternalCalls(':loadHealth'), []);
      assert.deepEqual(describeRequests(':loadHealth'), ['GET /api/health']);
    });
  });

  describe('規則：前端用到 Sentry、Stripe、Firebase Storage、GCS 這些套件，會列成外部服務並標成推測', () => {
    test('回報錯誤列成 Sentry，載入付款列成 Stripe.js', () => {
      assert.deepEqual(describeExternalCalls(':report'), ['Sentry http Sentry.captureException true']);
      assert.deepEqual(describeExternalCalls(':startPayment'), ['Stripe.js http loadStripe true']);
    });

    test('上傳頭像用到的三個呼叫都列成 Firebase Storage', () => {
      assert.deepEqual(describeExternalCalls(':uploadAvatar'), ['Firebase Storage storage uploadBytes true', 'Firebase Storage storage ref true', 'Firebase Storage storage getStorage true']);
    });

    test('用 `@google-cloud/storage` 開封存空間，列成 GCS', () => {
      assert.deepEqual(describeExternalCalls(':openArchive'), ['GCS storage new Storage true']);
    });

    test('回報錯誤指到原始檔第 28 行', () => {
      const call = SNAPSHOT.external_calls.find((entry) => entry.from.endsWith(':report'));

      assert.deepEqual(call?.location, { path: 'src/api.ts', start_line: 28, end_line: 28 });
    });
  });

  describe('規則：名稱剛好相同的自家程式，不會當成外部服務', () => {
    test('自己寫的物件取名 `Sentry`，不算', () => {
      assert.deepEqual(describeExternalCalls(':reportLocally'), []);
    });
  });
});
