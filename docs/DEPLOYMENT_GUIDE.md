# Deployment Guide (Zero-Account GitHub Pages Launch)

This setup is **100% free** and requires **zero external accounts**.

## Launch on GitHub Pages

1. Unzip `ghostechrepair-website.zip` and push the contents to your `GH0ST3CH/GH0ST3CH.github.io` repository (`main` branch).
2. In your GitHub repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The included `.github/workflows/deploy.yml` workflow will automatically install dependencies, run tests, build `dist/`, and publish to `https://GH0ST3CH.github.io/`.

No API keys, secrets, or third-party accounts are required.
