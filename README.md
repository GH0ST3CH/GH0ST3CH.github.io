# GhosTechRepair (GTR)

**Cybersecurity. Hardware. Open Source. Innovation.**

Official web platform for **GhosTechRepair (GTR)**, built for **100% free** deployment on GitHub Pages (`https://GH0ST3CH.github.io/`).

## Features

- **Home (`/`)**: Brand overview, established GTR logo, featured open-source GitHub builds (*Headless Nick*, *BLE-Hound*, *Wio-Terminal-TechNet*), YouTube/Instagram/TikTok links, and Open-Source Philosophy.
- **Browser Web Flasher (`/flasher`)**:
  - Powered by Espressif's official `esptool-js` over the Web Serial API.
  - Extensible driver architecture (`DriverManager`) supporting ESP32 / S2 / S3 / C2 / C3 / C5 / C6 / C61 / H2 / P4 and a Realtek AmebaD (`BW16 / RTL8720DN`) UART download adapter.
  - 100% local browser processing—firmware files are never uploaded to any server.
  - Hex offset validation, overlap detection, flash boundary checks, baud rate switching with fallback, live terminal, separate erase/flash progress bars, and destructive-operation confirmation modals.
- **Repair & Modifications (`/repair`)**:
  - Multi-section intake form with client validation, optional image attachment (JPEG/PNG/WebP <= 4 MB), honeypot spam protection, cooldown guard, and free Formspree delivery so your private email stays hidden.
- **Shop**: Directs to [`https://makinggk.com/`](https://makinggk.com/).
- **Legal & Security**: [Privacy Policy](/privacy), [Terms of Use](/terms), [NIST CSF 2.0 Mapping](docs/NIST_CSF_2_0_MAPPING.md), and [Security Architecture](docs/SECURITY_ARCHITECTURE.md).

## Quick Launch

1. Unzip and push the project to `GH0ST3CH/GH0ST3CH.github.io` (`main` branch).
2. In GitHub **Settings → Pages → Source**, choose **GitHub Actions**.
3. Follow [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md) to add your free `VITE_FORMSPREE_ENDPOINT` variable for Repair form email delivery.

## Local Development & Tests

```bash
npm install
npm test
npm run dev
```
