import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
} from 'firebase/ai';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
const cloudModelName = import.meta.env.VITE_CLOUD_MODEL || 'gemini-3.5-flash-lite';

let firebaseApp = null;
let aiInstance = null;
let appCheckActive = false;
let initError = null;

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.appId &&
      !firebaseConfig.apiKey.includes('YOUR_')
  );
}

function ensureFirebaseAI() {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (aiInstance) {
    return aiInstance;
  }
  try {
    firebaseApp = initializeApp(firebaseConfig);
    if (recaptchaSiteKey && !recaptchaSiteKey.includes('YOUR_')) {
      initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
      appCheckActive = true;
    }
    aiInstance = getAI(firebaseApp, { backend: new GoogleAIBackend() });
    return aiInstance;
  } catch (err) {
    initError = err instanceof Error ? err.message : String(err);
    return null;
  }
}

const ON_DEVICE_LANGUAGE_OPTIONS = {
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

export async function checkOnDeviceAvailability() {
  if (typeof window === 'undefined') {
    return { status: 'unavailable', api: 'none' };
  }
  try {
    if ('LanguageModel' in window && typeof window.LanguageModel?.availability === 'function') {
      const status = await window.LanguageModel.availability(ON_DEVICE_LANGUAGE_OPTIONS);
      return { status, api: 'window.LanguageModel' };
    }
    if (window.ai?.languageModel?.capabilities) {
      const caps = await window.ai.languageModel.capabilities();
      return { status: caps?.available || 'unavailable', api: 'window.ai.languageModel' };
    }
    return { status: 'unavailable', api: 'none' };
  } catch {
    return { status: 'unavailable', api: 'error' };
  }
}

export function getEnvironmentDiagnostics() {
  ensureFirebaseAI();
  return {
    firebaseConfigured: isFirebaseConfigured(),
    appCheckActive,
    cloudModelName,
    initError,
    projectId: firebaseConfig.projectId || 'Not configured',
  };
}

async function runChromeDirectOnDevice(prompt) {
  if (!('LanguageModel' in window)) {
    throw new Error(
      'Chrome Built-in AI (window.LanguageModel) is unavailable. Enable #prompt-api-for-gemini-nano in chrome://flags or configure Firebase .env for cloud fallback.'
    );
  }
  const availability = await window.LanguageModel.availability(ON_DEVICE_LANGUAGE_OPTIONS);
  if (availability === 'unavailable') {
    throw new Error('On-device Gemini Nano model is unavailable on this browser.');
  }
  const session = await window.LanguageModel.create(ON_DEVICE_LANGUAGE_OPTIONS);
  try {
    const text = await session.prompt(prompt);
    return {
      text,
      inferenceSource: InferenceSource.ON_DEVICE,
      via: 'Chrome Prompt API (Direct Local)',
    };
  } finally {
    if (typeof session.destroy === 'function') {
      session.destroy();
    }
  }
}

export async function executeHybridInference({
  mode,
  sanitizedLog,
  taskType,
}) {
  const startedAt = performance.now();

  const prompt =
    taskType === 'deep_rca'
      ? `You are a Principal Cloud & Network Reliability Engineer.
Analyze this SANITIZED incident log (all secrets and private IPs were already redacted locally on-device before cloud transmission).
Provide:
1. Root Cause Analysis (RCA)
2. Production Fix (exact commands or config snippet)
3. Prevention Guardrail

Sanitized Log:
${sanitizedLog}`
      : `You are a fast Edge SRE Assistant running local incident triage.
Analyze the sanitized incident input below and return concise triage in plain text:
- Severity (Critical / High / Medium)
- Likely Failure Component
- 3 Safe Diagnostic CLI Commands to run immediately

Sanitized Log:
${sanitizedLog}`;

  const ai = ensureFirebaseAI();

  if (!ai) {
    if (mode === InferenceMode.ONLY_IN_CLOUD) {
      throw new Error(
        'Cloud fallback requires Firebase configuration. Copy .env.example to .env and add your Firebase Web App credentials.'
      );
    }
    const localResult = await runChromeDirectOnDevice(prompt);
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      ...localResult,
      latencyMs,
      modeUsed: mode,
      appCheckVerified: false,
    };
  }

  const model = getGenerativeModel(ai, {
    mode,
    inCloudParams: {
      model: cloudModelName,
      generationConfig: {
        maxOutputTokens: taskType === 'deep_rca' ? 900 : 450,
        temperature: 0.2,
      },
    },
    onDeviceParams: {
      createOptions: ON_DEVICE_LANGUAGE_OPTIONS,
      promptOptions: {},
    },
  });

  const result = await model.generateContent(prompt);
  const latencyMs = Math.round(performance.now() - startedAt);
  const response = result.response;

  return {
    text: response.text(),
    inferenceSource: response.inferenceSource || InferenceSource.IN_CLOUD,
    latencyMs,
    modeUsed: mode,
    via: 'Firebase AI Logic SDK',
    appCheckVerified: appCheckActive,
  };
}

export { InferenceMode, InferenceSource };
