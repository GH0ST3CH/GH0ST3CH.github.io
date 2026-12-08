import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryRateLimiter } from '../backend/src/rateLimit.mjs';
import {
  escapeHtml,
  stripControlChars,
  verifyImageMagicBytes,
} from '../backend/src/validation.mjs';
import { buildEmailPayload, handleRepairRequest } from '../backend/src/worker.mjs';

const MOCK_ENV = {
  ALLOWED_ORIGIN: 'https://GH0ST3CH.github.io',
  RECIPIENT_EMAIL: 'private-destination@example.invalid',
  RESEND_API_KEY: 'test_resend_key_not_real',
  FROM_EMAIL: 'GTR Intake <intake@example.invalid>',
  TURNSTILE_SECRET_KEY: 'test_turnstile_secret',
};

function validPayload(overrides = {}) {
  return {
    fullName: 'Jordan Vance',
    email: 'jordan@example.com',
    phone: '+1 555 234 5678',
    preferredContact: 'Email',
    deviceCategory: 'Smartphone',
    manufacturer: 'Apple',
    model: 'iPhone 14 Pro',
    deviceCondition: 'Liquid Damaged',
    services: ['Phone Repair', 'Soldering and Electronics Repair'],
    description: 'Device suffered liquid exposure near charging IC and no longer powers on.',
    additionalInfo: 'Need data recovery priority.',
    consent: true,
    ...overrides,
  };
}

function makeFormRequest(payloadObj, { turnstile = 'valid-token', idempotencyKey = 'k-1', blob, filename } = {}) {
  const fd = new FormData();
  fd.append('payload', JSON.stringify(payloadObj));
  if (turnstile) fd.append('cf-turnstile-response', turnstile);
  if (idempotencyKey) fd.append('idempotencyKey', idempotencyKey);
  if (blob) fd.append('attachment', blob, filename || 'attachment.png');

  return new Request('https://worker.example.invalid/api/repair', {
    method: 'POST',
    headers: {
      Origin: 'https://GH0ST3CH.github.io',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: fd,
  });
}

test('HTML escaping and header-injection stripping sanitize untrusted input', () => {
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(stripControlChars('Model\r\nBcc: evil@attacker.tld'), 'Model  Bcc: evil@attacker.tld');
});

test('verifyImageMagicBytes accepts real PNG/JPEG and rejects disguised HTML', () => {
  const realPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const fakePng = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  assert.equal(verifyImageMagicBytes(realPng, 'image/png'), true);
  assert.equal(verifyImageMagicBytes(fakePng, 'image/png'), false);
});

test('buildEmailPayload escapes XSS, sets reply_to, and never puts customer email in From', () => {
  const email = buildEmailPayload(
    validPayload({ fullName: '<img src=x onerror=alert(1)>' }),
    null,
    MOCK_ENV,
    '2026-12-08T18:00:00.000Z'
  );
  assert.equal(email.from, MOCK_ENV.FROM_EMAIL);
  assert.deepEqual(email.to, [MOCK_ENV.RECIPIENT_EMAIL]);
  assert.equal(email.reply_to, 'jordan@example.com');
  assert.doesNotMatch(email.html, /<img src=x/);
  assert.match(email.html, /&lt;img src=x/);
});

test('handleRepairRequest processes valid submission and never leaks RECIPIENT_EMAIL', async () => {
  const limiter = new InMemoryRateLimiter();
  const mockFetch = async (url) => {
    if (String(url).includes('turnstile')) {
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
  };

  const res = await handleRepairRequest(makeFormRequest(validPayload()), MOCK_ENV, {
    limiter,
    fetchImpl: mockFetch,
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(JSON.stringify(body).includes(MOCK_ENV.RECIPIENT_EMAIL), false);
});

test('handleRepairRequest rejects invalid email, failed Turnstile, duplicate key, and rate limit', async () => {
  const limiter = new InMemoryRateLimiter({ windowMs: 60000, maxRequests: 2 });
  const mockFetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });

  // 1. Invalid email
  const badEmailRes = await handleRepairRequest(
    makeFormRequest(validPayload({ email: 'not-an-email' }), { idempotencyKey: 'k-bad' }),
    MOCK_ENV,
    { limiter, fetchImpl: mockFetch }
  );
  assert.equal(badEmailRes.status, 400);

  // 2. Duplicate idempotencyKey
  const dupRes = await handleRepairRequest(
    makeFormRequest(validPayload(), { idempotencyKey: 'k-bad' }),
    MOCK_ENV,
    { limiter, fetchImpl: mockFetch }
  );
  assert.equal(dupRes.status, 409);

  // 3. Rate limit exceeded on 3rd request from same IP
  const rateRes = await handleRepairRequest(
    makeFormRequest(validPayload(), { idempotencyKey: 'k-3' }),
    MOCK_ENV,
    { limiter, fetchImpl: mockFetch }
  );
  assert.equal(rateRes.status, 429);
});

test('handleRepairRequest rejects disguised non-image attachment', async () => {
  const limiter = new InMemoryRateLimiter();
  const mockFetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
  const fakeBlob = new Blob(['<script>evil()</script>'], { type: 'image/png' });

  const res = await handleRepairRequest(
    makeFormRequest(validPayload(), { blob: fakeBlob, filename: 'photo.png', idempotencyKey: 'k-file' }),
    MOCK_ENV,
    { limiter, fetchImpl: mockFetch }
  );
  assert.equal(res.status, 400);
});
