# OSAMA — Android Build & Google Play Store Guide

> **Build Environment Notice**: The OSAMA web bundle and native Capacitor Android project (`android/`) are generated and synced cleanly here. However, compiling signed `.apk` / `.aab` binaries requires **JDK 17**, **Gradle**, and the **Android SDK (API 35)**, which are not installed in this cloud workspace. Use either a local machine with Android Studio or the included GitHub Actions workflow (`.github/workflows/android-build.yml`) to produce the installable binaries.

## 1. App Identity

- **App Name**: `OSAMA`
- **Subtitle**: `ICT Trading Intelligence`
- **Package ID**: `com.osama.ict`
- **Version**: `1.0.0` (`versionCode: 1`)
- **Min SDK**: API 24 (Android 7.0)
- **Target SDK**: API 35 (Android 15 — meets Google Play 2025/2026 requirements)

## 2. Connecting the Android App to Your Live Backend

Set these environment variables before running `npm run build && npx cap sync android`:

```bash
export VITE_API_BASE_URL="https://YOUR-DEPLOYED-OSAMA-SERVER"
export VITE_WS_BASE_URL="wss://YOUR-DEPLOYED-OSAMA-SERVER"
npm run build:android-prep
```

Because Android enforces HTTPS (`network_security_config.xml`), always use `https://` and `wss://` production URLs.

## 3. Generating a Release Signing Keystore

Never commit `.jks` files or passwords to Git. Generate your private upload keystore locally:

```bash
keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore osama-release.jks \
  -alias osama-upload \
  -keyalg RSA -keysize 2048 -validity 10000
```

Store `OSAMA_KEYSTORE_PATH`, `OSAMA_KEYSTORE_PASSWORD`, `OSAMA_KEY_ALIAS`, and `OSAMA_KEY_PASSWORD` strictly in environment variables or GitHub Actions Secrets.

## 4. Local APK & AAB Build Commands

```bash
# Sync latest web assets into android/
npm run build:android-prep

# Build Debug APK
cd android && ./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk

# Build Signed Release APK
export OSAMA_KEYSTORE_PATH=/absolute/path/to/osama-release.jks
export OSAMA_KEYSTORE_PASSWORD="YOUR_STORE_PASSWORD"
export OSAMA_KEY_ALIAS="osama-upload"
export OSAMA_KEY_PASSWORD="YOUR_KEY_PASSWORD"
./gradlew assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk

# Build Signed Google Play App Bundle (AAB)
./gradlew bundleRelease
# Output: android/app/build/outputs/bundle/release/app-release.aab

# Install on a connected Android device via ADB
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## 5. GitHub Actions Cloud Build

Push to GitHub and configure optional secrets under **Settings → Secrets and variables → Actions**:
- `VITE_API_BASE_URL`
- `VITE_WS_BASE_URL`
- `ANDROID_KEYSTORE_BASE64` (`base64 -w0 osama-release.jks`)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Then run **Actions → Build OSAMA Android APK & AAB → Run workflow** to download `osama-debug-apk` and `osama-release-artifacts`.

## 6. Google Play Store Listing Copy

- **App Name (max 30 chars)**: `OSAMA: ICT Trading Terminal`
- **Short Description (max 80 chars)**: `Real-time XAUUSD charts, ICT setups, SMC structure, and risk tools.`
- **Full Description**:
  > OSAMA is a professional market intelligence terminal specialized in Gold (XAUUSD) with multi-asset support. Track real-time WebSocket prices, bid/ask spreads, candlesticks and line charts with Entry, Stop Loss, and Take Profit overlays, Smart Money Concepts (BOS, CHoCH, Order Blocks, FVG, BSL/SSL), 12 automated ICT strategy scanners, DST-aware trading sessions, position-size risk calculator, historical backtesting, trading journal, and bilingual English / Arabic (RTL) support.
  >
  > Disclaimer: OSAMA is an analytical and educational tool only. It does not execute broker orders, hold user funds, manage investments, or guarantee trading profits. All market feeds display explicit LIVE, DELAYED, DISCONNECTED, RECONNECTING, or MARKET CLOSED provenance.

## 7. Play Store Financial App Policy & Data Safety Checklist

- [ ] **No Trade Execution / Brokerage Claims**: Mark as *Analytical / Educational Financial Tool* — auto-execution is permanently locked (`SIGNAL_ONLY_DISABLED`).
- [ ] **Risk Disclosure**: Displayed clearly inside listing and app; no guaranteed-return claims.
- [ ] **Privacy Policy URL**: Host a public HTTPS privacy policy (template below) and link it in Play Console.
- [ ] **Data Safety Form**:
  - Account info (optional Google Sign-In email/name via Firebase Auth) — encrypted in transit, used strictly for optional cloud sync of journal/settings.
  - App activity / trade journal notes — user-provided, optional, deletable in-app.
  - No sale of personal data; no background location; no contacts/SMS/call permissions.
- [ ] **Store Graphics**:
  - App icon: `public/pwa-512x512.png` (512×512 PNG)
  - Feature graphic: `public/play-store/feature-graphic.png` (resize to exact 1024×500 before upload)
  - Phone screenshots: capture Dashboard, Live Chart, ICT Scanner, and Arabic RTL views at 9:16 portrait.

## 8. Privacy Policy Template

> **Privacy Policy — OSAMA ICT Trading Intelligence**
> Last updated: December 2026
>
> OSAMA processes optional Google account identifiers (email, display name) solely via Firebase Authentication when you sign in to sync your trading journal, saved AI analyses, and preferences across devices. Guest mode keeps data exclusively on your device. Market prices are streamed via HTTPS/WSS proxies and never include personal trading credentials. We do not sell personal data or place brokerage orders. To request data deletion, remove entries inside the app or contact the developer email listed on Google Play.
