import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractInlineProject } from './inline-snapshot.ts';

const SNAPSHOT = extractInlineProject({
  'src/api.ts': `
import axios from 'axios';
import * as Sentry from '@sentry/react';
import { loadStripe } from '@stripe/stripe-js';
import { getStorage, ref, uploadBytes } from 'firebase/storage';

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

test('a fetch to a constant absolute URL is an external call to that host and also a request digua can match to our backend', () => {
  assert.deepEqual(describeExternalCalls(':loadWeather'), ['api.weather.example.com http GET https://api.weather.example.com/v1/forecast false']);
  assert.deepEqual(describeRequests(':loadWeather'), ['GET /v1/forecast']);
});

test('an axios instance with an absolute base URL is an external call and a request with the same path', () => {
  assert.deepEqual(describeExternalCalls(':loadPlace'), ['maps.example.com http GET https://maps.example.com/api/places/* false']);
  assert.deepEqual(describeRequests(':loadPlace'), ['GET /api/places/*']);
});

test('a relative /api request stays a backend request and is not an external call', () => {
  assert.deepEqual(describeExternalCalls(':saveOrder'), []);
  assert.deepEqual(describeRequests(':saveOrder'), ['PUT /api/orders/*']);
});

test('a localhost URL stays a backend request', () => {
  assert.deepEqual(describeExternalCalls(':loadHealth'), []);
  assert.deepEqual(describeRequests(':loadHealth'), ['GET /api/health']);
});

test('a call into a known SDK is a heuristic external call named after the service', () => {
  assert.deepEqual(describeExternalCalls(':report'), ['Sentry http Sentry.captureException true']);
  assert.deepEqual(describeExternalCalls(':startPayment'), ['Stripe.js http loadStripe true']);
});

test('a storage SDK call is a storage external call', () => {
  assert.deepEqual(describeExternalCalls(':uploadAvatar'), ['Firebase Storage storage uploadBytes true', 'Firebase Storage storage ref true', 'Firebase Storage storage getStorage true']);
});

test('a local object or function named like an SDK is not an external call', () => {
  assert.deepEqual(describeExternalCalls(':reportLocally'), []);
});

test('an external call points at the source line of the call', () => {
  const call = SNAPSHOT.external_calls.find((entry) => entry.from.endsWith(':report'));

  assert.deepEqual(call?.location, { path: 'src/api.ts', start_line: 27, end_line: 27 });
});
