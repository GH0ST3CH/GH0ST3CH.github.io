# GhosTechRepair Security Architecture

## 1. Architecture & Trust Boundaries

The platform is intentionally split into two isolated components:

1. **Public Static Frontend (GitHub Pages — `https://GH0ST3CH.github.io/`)**
   - Contains zero secrets, zero API keys, and zero private email addresses.
   - Executes the **Web Flasher** 100% client-side in browser memory using the Web Serial API. Firmware binaries never leave the user's machine.
2. **Isolated Serverless Intake Backend (Cloudflare Worker — `backend/`)**
   - Receives `POST /api/repair` multipart submissions over HTTPS.
   - Holds `RECIPIENT_EMAIL`, `RESEND_API_KEY`, `FROM_EMAIL`, and `TURNSTILE_SECRET_KEY` exclusively as encrypted Cloudflare Worker secrets.

## 2. Web Flasher Security Controls

- **Explicit User Gesture:** `navigator.serial.requestPort()` is invoked only on explicit button click.
- **No Telemetry on Hardware:** Serial port VID/PID, chip models, and firmware hashes are never sent to analytics or external servers.
- **Input & Boundary Validation:** `validateFirmwareFiles()` rejects empty files, blocked extensions (`.html`, `.js`, `.exe`, etc.), malformed hex offsets, overlapping flash address ranges, and images exceeding detected flash size.
- **Destructive Action Guards:** `Full Erase` and `Erase Before Flash` require explicit modal confirmation explaining permanent loss of firmware, NVS settings, and stored credentials.

## 3. Repair Form & Backend Protections

- **CORS Restriction:** Worker responds with `Access-Control-Allow-Origin` only for the configured `ALLOWED_ORIGIN` (`https://GH0ST3CH.github.io`).
- **Bot & Abuse Mitigation:** Cloudflare Turnstile verification (`siteverify`) + sliding-window rate limiting (`429`) + per-attempt idempotency key deduplication (`409`). Pair with Cloudflare WAF Rate Limiting rules at the edge for cross-POP enforcement.
- **Injection & XSS Prevention:**
  - All user fields are HTML-escaped (`escapeHtml`) before embedding in email HTML.
  - Subject lines and sender names are stripped of `\r`, `\n`, and control characters (`stripControlChars`) to prevent email header injection.
  - Customer email is placed in `reply_to`, never in an untrusted `From` header.
- **Attachment Safety:** Uploads are capped at 4 MB, restricted to `image/jpeg`, `image/png`, and `image/webp`, and verified against actual file magic bytes (`verifyImageMagicBytes`) to block disguised HTML/SVG/executables.

## 4. GitHub Repository Hardening Recommendations

1. Enable **2FA/MFA** on the GitHub and Cloudflare accounts.
2. Enable **Branch Protection** on `main` (require PR reviews and passing `security.yml` status checks).
3. Enable GitHub **Secret Scanning**, **Push Protection**, and **Dependabot alerts**.
4. Note: GitHub Pages provides HTTPS but does **not** provide application-layer WAF or comprehensive DDoS protection, nor custom HTTP security headers (`X-Frame-Options`, `Strict-Transport-Security`). If you attach a custom domain, proxy DNS through **Cloudflare** to enforce WAF, DDoS mitigation, HSTS, and HTTP response headers at the edge.
