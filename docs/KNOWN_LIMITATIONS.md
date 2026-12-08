# Known Limitations & Hardware Compatibility Notes

## 1. Software-Tested vs. Hardware-Verified Status

- **Software-Verified:** All unit, protocol, validation, backend Worker, and security tests in `tests/*.test.mjs` were executed and passed in Node.js v18.20.4.
- **Not Hardware-Verified in Sandbox:** Physical ESP32 and BW16 hardware boards were not connected in this build environment. Hardware-level flashing via `esptool-js` and `AmebaDSerialAdapter` must be verified on your physical development boards before announcing hardware-verified status for specific board revisions.

## 2. Web Serial Browser & OS Limitations

- The Web Flasher relies on the browser **Web Serial API** (`navigator.serial`), which requires a secure HTTPS context and explicit user permission.
- **Supported:** Desktop Google Chrome (v89+) and Microsoft Edge (v89+) on Windows, macOS, and Linux (with appropriate USB-UART drivers such as CP210x, CH340, or FTDI).
- **Unsupported:** Safari, Firefox, and standard mobile browsers (iOS/Android) do not support Web Serial. The rest of the GhosTechRepair website remains fully usable on all browsers and mobile devices.

## 3. Realtek BW16 (RTL8720DN) Flashing Prerequisites

- Standard AI-Thinker BW16 boards wire their onboard USB-UART bridge to `D4/D5` rather than `D0/D1` (the ROM download UART), and lack DTR/RTS auto-reset circuitry.
- Entering download mode requires either an external USB-UART adapter on `D0/D1` (or bridging `D0–D4` and `D1–D5`) and manually holding `BURN` while pressing `RST`.
- Realtek's `imgtool_flashloader_amebad.bin` is a proprietary SDK binary and is not redistributed in this open-source repository. Users flashing BW16 via Web Serial must supply their own official `imgtool_flashloader_amebad.bin` alongside their `km0_boot_all.bin` / `km4_boot_all.bin` / `km0_km4_image2.bin` images, or use Realtek's official AmebaD Image Tool.

## 4. GitHub Pages Static Hosting Limitations

- GitHub Pages does not allow custom server-side HTTP response headers (such as `Strict-Transport-Security`, `X-Frame-Options`, or HTTP-level `Content-Security-Policy`).
- CSP and Referrer-Policy are enforced via `<meta>` tags in `index.html` and `public/404.html`. For full edge WAF, DDoS protection, and HTTP security headers, place a custom domain behind Cloudflare's proxy.
