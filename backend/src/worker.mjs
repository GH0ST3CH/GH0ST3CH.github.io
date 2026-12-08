import { InMemoryRateLimiter } from './rateLimit.mjs';
import {
  escapeHtml,
  stripControlChars,
  validateRepairSubmission,
  verifyImageMagicBytes,
} from './validation.mjs';

const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB total multipart limit
const defaultLimiter = new InMemoryRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 5 });

function securityHeaders(corsOrigin) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  };
  if (corsOrigin) {
    headers['Access-Control-Allow-Origin'] = corsOrigin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function resolveCorsOrigin(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = env.ALLOWED_ORIGIN || '';
  if (origin && allowed && origin === allowed) {
    return origin;
  }
  if (
    env.ALLOW_LOCALHOST === 'true' &&
    /^http:\/\/localhost(:\d+)?$/.test(origin)
  ) {
    return origin;
  }
  return '';
}

function uint8ToBase64(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function verifyTurnstile(token, remoteIp, secretKey, fetchImpl) {
  if (!secretKey) return true; // Optional only when Turnstile is not yet configured
  if (!token || typeof token !== 'string') return false;

  const body = new URLSearchParams({
    secret: secretKey,
    response: token,
  });
  if (remoteIp) {
    body.set('remoteip', remoteIp);
  }

  const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });
  if (!res.ok) return false;
  const data = await res.json();
  return Boolean(data.success);
}

export function buildEmailPayload(payload, attachmentInfo, env, submittedAtIso) {
  const safeName = stripControlChars(payload.fullName);
  const safeEmail = stripControlChars(payload.email);
  const safeCategory = stripControlChars(payload.deviceCategory);
  const safeManufacturer = stripControlChars(payload.manufacturer);
  const safeModel = stripControlChars(payload.model);

  const subject = `[GTR Repair] ${safeCategory} — ${safeManufacturer} ${safeModel}`;
  const servicesList = payload.services.map((s) => escapeHtml(s)).join(', ');

  const html = `
    <div style="font-family: sans-serif; color: #111827; max-width: 680px;">
      <h2 style="border-bottom: 2px solid #0ea5e9; padding-bottom: 8px;">New GhosTechRepair Service Request</h2>
      <p><strong>Submitted (UTC):</strong> ${escapeHtml(submittedAtIso)}</p>
      <h3>Customer Information</h3>
      <ul>
        <li><strong>Name:</strong> ${escapeHtml(safeName)}</li>
        <li><strong>Email:</strong> ${escapeHtml(safeEmail)}</li>
        <li><strong>Phone:</strong> ${escapeHtml(payload.phone || 'Not provided')}</li>
        <li><strong>Preferred Contact:</strong> ${escapeHtml(payload.preferredContact)}</li>
      </ul>
      <h3>Device Information</h3>
      <ul>
        <li><strong>Category:</strong> ${escapeHtml(safeCategory)}</li>
        <li><strong>Manufacturer:</strong> ${escapeHtml(safeManufacturer)}</li>
        <li><strong>Model:</strong> ${escapeHtml(safeModel)}</li>
        <li><strong>Condition:</strong> ${escapeHtml(payload.deviceCondition)}</li>
        <li><strong>Requested Services:</strong> ${servicesList}</li>
      </ul>
      <h3>Problem / Modification Description</h3>
      <pre style="white-space: pre-wrap; background: #f3f4f6; padding: 12px; border-radius: 6px;">${escapeHtml(
        payload.description
      )}</pre>
      ${
        payload.additionalInfo
          ? `<h3>Additional Information</h3><p>${escapeHtml(payload.additionalInfo)}</p>`
          : ''
      }
      <p><strong>Attachment:</strong> ${
        attachmentInfo ? `${escapeHtml(attachmentInfo.filename)} (${attachmentInfo.size} bytes)` : 'None'
      }</p>
    </div>
  `.trim();

  const text = [
    'New GhosTechRepair Service Request',
    `Submitted (UTC): ${submittedAtIso}`,
    `Name: ${safeName}`,
    `Email: ${safeEmail}`,
    `Phone: ${payload.phone || 'Not provided'}`,
    `Preferred Contact: ${payload.preferredContact}`,
    `Device: ${safeCategory} | ${safeManufacturer} ${safeModel} (${payload.deviceCondition})`,
    `Services: ${payload.services.join(', ')}`,
    'Description:',
    payload.description,
    payload.additionalInfo ? `Additional Info: ${payload.additionalInfo}` : '',
    `Attachment: ${attachmentInfo ? attachmentInfo.filename : 'None'}`,
  ]
    .filter(Boolean)
    .join('\n');

  const emailBody = {
    from: env.FROM_EMAIL,
    to: [env.RECIPIENT_EMAIL],
    reply_to: safeEmail,
    subject,
    html,
    text,
  };

  if (attachmentInfo) {
    emailBody.attachments = [
      {
        filename: stripControlChars(attachmentInfo.filename).slice(0, 100) || 'attachment.img',
        content: attachmentInfo.base64,
      },
    ];
  }

  return emailBody;
}

export async function handleRepairRequest(
  request,
  env,
  { limiter = defaultLimiter, fetchImpl = fetch, now = Date.now() } = {}
) {
  const corsOrigin = resolveCorsOrigin(request, env);
  const headers = securityHeaders(corsOrigin);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  const url = new URL(request.url);
  if (request.method !== 'POST' || (url.pathname !== '/api/repair' && url.pathname !== '/')) {
    return new Response(JSON.stringify({ ok: false, message: 'Method or route not found.' }), {
      status: 404,
      headers,
    });
  }

  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (contentLength > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ ok: false, message: 'Submission payload too large.' }), {
      status: 413,
      headers,
    });
  }

  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For') ||
    'unknown';

  const rate = limiter.checkRateLimit(clientIp, now);
  if (!rate.allowed) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Too many requests. Please try again later.' }),
      { status: 429, headers }
    );
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(JSON.stringify({ ok: false, message: 'Malformed form submission.' }), {
      status: 400,
      headers,
    });
  }

  const idempotencyKey = formData.get('idempotencyKey');
  if (idempotencyKey && !limiter.checkAndMarkIdempotency(String(idempotencyKey), now)) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Duplicate submission detected.' }),
      { status: 409, headers }
    );
  }

  let payload;
  try {
    const rawPayload = formData.get('payload');
    payload = JSON.parse(typeof rawPayload === 'string' ? rawPayload : '{}');
  } catch {
    return new Response(JSON.stringify({ ok: false, message: 'Invalid JSON payload.' }), {
      status: 400,
      headers,
    });
  }

  const validation = validateRepairSubmission(payload);
  if (!validation.valid) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Validation failed. Please check required fields.' }),
      { status: 400, headers }
    );
  }

  const turnstileToken = formData.get('cf-turnstile-response');
  const turnstileOk = await verifyTurnstile(
    turnstileToken,
    clientIp,
    env.TURNSTILE_SECRET_KEY,
    fetchImpl
  );
  if (!turnstileOk) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Bot verification failed. Please retry.' }),
      { status: 403, headers }
    );
  }

  let attachmentInfo = null;
  const file = formData.get('attachment');
  if (file && typeof file === 'object' && typeof file.arrayBuffer === 'function' && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!verifyImageMagicBytes(bytes, file.type)) {
      return new Response(
        JSON.stringify({
          ok: false,
          message: 'Attachment rejected. Only valid JPEG, PNG, or WebP images up to 4 MB are allowed.',
        }),
        { status: 400, headers }
      );
    }
    attachmentInfo = {
      filename: file.name || 'device-image.jpg',
      size: bytes.length,
      base64: uint8ToBase64(bytes),
    };
  }

  if (!env.RECIPIENT_EMAIL || !env.RESEND_API_KEY || !env.FROM_EMAIL) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Service temporarily unavailable.' }),
      { status: 503, headers }
    );
  }

  const emailBody = buildEmailPayload(
    payload,
    attachmentInfo,
    env,
    new Date(now).toISOString()
  );

  const emailRes = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(emailBody),
  });

  if (!emailRes.ok) {
    return new Response(
      JSON.stringify({ ok: false, message: 'Unable to deliver request at this time.' }),
      { status: 502, headers }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      message: 'Repair request submitted successfully.',
    }),
    { status: 200, headers }
  );
}

export default {
  async fetch(request, env) {
    return handleRepairRequest(request, env);
  },
};
