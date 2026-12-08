/**
 * Sliding-window rate limiter and idempotency guard.
 * Note: In Cloudflare Workers production, pair with Cloudflare WAF Rate Limiting
 * rules at the edge for cross-POP enforcement.
 */
export class InMemoryRateLimiter {
  constructor({ windowMs = 10 * 60 * 1000, maxRequests = 5 } = {}) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.ipBuckets = new Map();
    this.seenIdempotencyKeys = new Map();
  }

  checkRateLimit(clientKey, now = Date.now()) {
    const key = String(clientKey || 'unknown');
    const cutoff = now - this.windowMs;
    const timestamps = (this.ipBuckets.get(key) || []).filter((t) => t > cutoff);

    if (timestamps.length >= this.maxRequests) {
      this.ipBuckets.set(key, timestamps);
      return { allowed: false, remaining: 0 };
    }

    timestamps.push(now);
    this.ipBuckets.set(key, timestamps);
    return { allowed: true, remaining: this.maxRequests - timestamps.length };
  }

  checkAndMarkIdempotency(idempotencyKey, now = Date.now()) {
    if (!idempotencyKey || typeof idempotencyKey !== 'string') {
      return true;
    }
    // Prune expired keys
    for (const [k, ts] of this.seenIdempotencyKeys.entries()) {
      if (now - ts > this.windowMs) {
        this.seenIdempotencyKeys.delete(k);
      }
    }
    if (this.seenIdempotencyKeys.has(idempotencyKey)) {
      return false;
    }
    this.seenIdempotencyKeys.set(idempotencyKey, now);
    return true;
  }
}
