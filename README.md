# AirGap Ops

**Zero-Leak Hybrid AI Incident Triage and Config Copilot for Engineers**

Built for **#BuildHybridAI 2026** using the **Firebase AI Logic Hybrid Inference SDK**, **Chrome Built-in AI (Gemini Nano)**, and **Firebase App Check**.

## Why Hybrid AI Matters Here

Cloud, DevOps, and Network engineers regularly debug server logs, database panic traces, `.env` configs, and Cisco/Nginx files that contain AWS keys, database passwords, Bearer tokens, and RFC1918 private IPs. Sending raw logs directly to a cloud LLM creates credential leakage risk and fails completely in air-gapped server rooms or unstable field connections.

**AirGap Ops** solves both constraints with a two-stage hybrid pipeline:

1. **Stage 1: Local Shield and Fast Triage (`ON_DEVICE`)**
   - Deterministic local credential and RFC1918 IP redaction runs in the browser before any network request can occur.
   - Using `InferenceMode.PREFER_ON_DEVICE` (with Chrome Gemini Nano via the Prompt API), fast incident triage and safe diagnostic CLI commands run locally at $0 cloud cost and offline.
2. **Stage 2: Sanitized Cloud Deep-Dive (`IN_CLOUD`)**
   - When the user escalates for full Root Cause Analysis (RCA) and production remediation scripts, or when a browser lacks on-device model support, Firebase AI Logic automatically routes the **already-sanitized payload** to cloud Gemini (`GoogleAIBackend`).
   - All cloud inference requests are protected with **Firebase App Check (`ReCaptchaV3Provider`)**.

## Tech Stack

- **Frontend:** Vite, React 19, Vanilla CSS design tokens (Light and Dark mode, WCAG AA contrast checked)
- **Hybrid AI SDK:** `firebase/ai` (`getAI`, `GoogleAIBackend`, `getGenerativeModel`, `InferenceMode`, `InferenceSource`)
- **Security:** `firebase/app-check` (`initializeAppCheck`, `ReCaptchaV3Provider`) + local regex secret/PII sanitizer
- **Hosting:** Firebase Hosting

## Local Setup Instructions

### 1. Prerequisites

- Node.js 20+
- Google Chrome Desktop 139+ (for on-device Gemini Nano testing)
- A Firebase project on the Spark (free) or Blaze plan with **AI Logic (Gemini Developer API)** enabled

### 2. Enable On-Device Gemini Nano in Chrome (Optional for Local Mode)

1. Open `chrome://flags` in Google Chrome.
2. Enable `#prompt-api-for-gemini-nano`.
3. Set `#optimization-guide-on-device-model` to **Enabled BypassPerfRequirement**.
4. Relaunch Chrome, open DevTools Console (`about:blank`), and run:
   ```js
   await LanguageModel.availability();
   ```

### 3. Install and Configure Environment

```bash
git clone https://github.com/LiZUie/Zero-Leak-Hybrid-AI-Incident-Triage-Config-Copilot-for-Engineers.git
cd Zero-Leak-Hybrid-AI-Incident-Triage-Config-Copilot-for-Engineers
npm install
cp .env.example .env
```

Fill in `.env` with your Firebase Web App config and reCAPTCHA v3 site key from the Firebase Console:

- Enable **AI Logic** -> choose **Gemini Developer API**
- Enable **App Check** -> register your Web App with **reCAPTCHA v3** and enforce it on Firebase AI Logic

### 4. Run Locally

```bash
npm run dev
```

### 5. Run Sanitizer Self-Check and Production Build

```bash
node tests/sanitizer.test.mjs
npm run build
```

### 6. Deploy to Firebase Hosting

```bash
npx firebase login
npx firebase init hosting
npx firebase deploy --only hosting
```

## License

MIT License. See [LICENSE](./LICENSE).
