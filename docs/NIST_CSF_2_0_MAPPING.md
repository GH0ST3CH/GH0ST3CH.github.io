# NIST Cybersecurity Framework (CSF) 2.0 Control Mapping

> **Important Scope & Compliance Statement:**  
> This document maps technical and operational controls implemented in the **GhosTechRepair (GTR)** platform to **NIST Cybersecurity Framework (CSF) 2.0** functions and categories. Implementing these controls establishes a structured security baseline, **not** formal NIST certification, accreditation, or guaranteed compliance.

## 1. GOVERN (GV)

| CSF 2.0 Category | Implementation in GhosTechRepair |
| :--- | :--- |
| **GV.OC — Organizational Context** | Platform separated into two trust zones: public static frontend (`GH0ST3CH.github.io`) and isolated Cloudflare Worker intake (`backend/`). |
| **GV.RM — Risk Management Strategy** | Threat model prioritizes protection against unauthorized secret exposure, form abuse/spam, XSS/injection, supply-chain compromise, and accidental flash bricking. |
| **GV.RR — Roles & Responsibilities** | Repository owner maintains MFA-protected GitHub and Cloudflare accounts, reviews Dependabot PRs, and manages secret rotation. |
| **GV.PO — Policy** | Published [Privacy Policy](/privacy) and [Terms of Use](/terms); strict no-secrets-in-git policy enforced by automated tests (`tests/security.test.mjs`). |
| **GV.SC — Supply Chain Risk Management** | All frontend/backend dependencies pinned to exact versions in `package.json` and `backend/package.json`; automated weekly Dependabot updates and `npm audit` CI checks. |

## 2. IDENTIFY (ID)

| CSF 2.0 Category | Implementation in GhosTechRepair |
| :--- | :--- |
| **ID.AM — Asset Management** | Inventory: (1) GitHub Pages static SPA (`dist/`), (2) Cloudflare Worker (`ghostechrepair-intake-worker`), (3) Cloudflare Turnstile widget, (4) Resend transactional email API, (5) GitHub Actions workflows. |
| **ID.RA — Risk Assessment** | Attack surfaces documented in `docs/SECURITY_ARCHITECTURE.md`: Web Serial local execution, repair form endpoint (`POST /api/repair`), image attachment parsing, and CI/CD pipeline. |
| **ID.IM — Improvement** | Weekly `security.yml` audit workflow and post-incident review procedure. |

## 3. PROTECT (PR)

| CSF 2.0 Category | Implementation in GhosTechRepair |
| :--- | :--- |
| **PR.AA — Identity & Access Management** | Least-privilege GitHub Actions permissions (`contents: read`, `pages: write`, `id-token: write`); Cloudflare Worker secrets isolated via `wrangler secret`. |
| **PR.DS — Data Security** | HTTPS/TLS enforced; `RECIPIENT_EMAIL` never present in frontend code, HTML, or API responses; firmware binaries processed strictly in local browser memory. |
| **PR.PS — Platform Security** | Strict Content Security Policy (`object-src 'none'`, no `unsafe-inline` scripts), `Referrer-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` on Worker responses. |
| **PR.IR — Technology Infrastructure Resilience** | Input validation (`src/repair/repairValidator.mjs`, `backend/src/validation.mjs`), HTML escaping, control-char stripping, image magic-byte verification, rate limiting, and Turnstile bot protection. |

## 4. DETECT (DE)

| CSF 2.0 Category | Implementation in GhosTechRepair |
| :--- | :--- |
| **DE.CM — Continuous Monitoring** | Cloudflare Worker analytics/logs track 400/403/409/429/5xx response spikes; GitHub Secret Scanning and Dependabot alerts monitor repository & dependency vulnerabilities. |
| **DE.AE — Adverse Event Analysis** | Privacy-conscious logging: Worker avoids logging full customer PII or attachments while surfacing HTTP status codes and rate-limit triggers. |

## 5. RESPOND (RS)

| CSF 2.0 Category | Incident Response Procedures |
| :--- | :--- |
| **RS.MA — Incident Management** | **Website Defacement / Unauthorized Repo Change:** Immediately revert `main` branch, revoke GitHub PATs/sessions, rotate MFA, and re-run `deploy.yml`. |
| **RS.MI — Incident Mitigation** | **Backend / Form Abuse:** Tighten Cloudflare WAF rate-limit rules, enable Turnstile "Always" challenge mode, or temporarily disable Worker route. **Secret Exposure:** Immediately revoke and rotate `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, and `RECIPIENT_EMAIL` via `wrangler secret put`. |

## 6. RECOVER (RC)

| CSF 2.0 Category | Recovery Procedures |
| :--- | :--- |
| **RC.RP — Incident Recovery Plan Execution** | **Frontend Recovery:** GitHub repository serves as immutable source of truth; redeploy clean build from verified commit via `actions/deploy-pages`. **Backend Recovery:** Redeploy Worker (`wrangler deploy`) after rotating all secrets. |
| **RC.CO — Recovery Communication** | Conduct post-incident root-cause review, document findings, and update `security.yml` / validation rules to prevent recurrence. |
