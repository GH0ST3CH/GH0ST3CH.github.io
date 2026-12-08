# Testing & Quality Assurance Report

**Test Runner:** Node.js v18.20.4 (`node --test tests/*.test.mjs`)  
**Date:** December 8, 2026  
**Result:** **19 / 19 Passed (0 Failed)**

## 1. Software-Verified Test Coverage

| Test Suite | Tests | Status | Scope Verified |
| :--- | :---: | :---: | :--- |
| `tests/flasher.test.mjs` | 5 | Passed | Hex offset parsing, byte formatting, multi-BIN Espressif validation, overlapping range detection, flash boundary overflow, blocked/empty file rejection. |
| `tests/amebad.test.mjs` | 4 | Passed | Realtek AmebaD `0x15` NAK stream detection, `0x05` ENQ baud negotiation frames, 1032-byte `0x02` block framing & checksum, mocked `SerialPort` stream block transfer with `0x06` ACK. |
| `tests/backend.test.mjs` | 6 | Passed | HTML XSS escaping, email header-injection stripping, JPEG/PNG/WebP magic-byte verification, `reply_to` vs `from` separation, Turnstile enforcement, rate limiting (`429`), idempotency (`409`), zero `RECIPIENT_EMAIL` leakage. |
| `tests/security.test.mjs` | 4 | Passed | Repository-wide scan confirming `iamghostechrepair@gmail.com` is absent from all client/backend files, zero `dangerouslySetInnerHTML` or `eval()`, strict CSP without `unsafe-inline` scripts, and exact Shop/YouTube/Instagram URLs. |

## 2. Hardware & End-to-End Verification Status

The following require physical hardware and live Cloudflare/Resend credentials after deployment:

- Physical USB-Serial connection and `esptool-js` flashing on ESP32 / ESP32-S3 / ESP32-C3 / ESP32-C6 hardware.
- Physical UART `D0/D1` download-mode flashing on Realtek BW16 (`RTL8720DN`) with `imgtool_flashloader_amebad.bin`.
- Live Turnstile + Resend email delivery from `https://GH0ST3CH.github.io/` to the configured `RECIPIENT_EMAIL`.
- Production `npm ci && npm run build` and `npm audit` execution in GitHub Actions.
