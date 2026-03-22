/**
 * ALPR Service — communicates with the Python ALPR FastAPI server.
 */
const DEFAULT_TIMEOUT_MS = 12000;

function resolveAlprBase() {
  if (import.meta.env.VITE_ALPR_URL) {
    return import.meta.env.VITE_ALPR_URL;
  }

  if (typeof window === 'undefined') {
    return 'http://localhost:8000';
  }

  const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const hostname = window.location.hostname || 'localhost';
  return `${protocol}//${hostname}:8000`;
}

const ALPR_BASE = resolveAlprBase();

async function fetchJson(path, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${ALPR_BASE}${path}`, {
      ...options,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const err = new Error(data.detail || `ALPR HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }

    return data;
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('ALPR request timed out');
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * POST /detect — send a base64 image and get detected license plates.
 * @param {string} imageBase64 - Base64-encoded image (with or without data-url prefix)
 * @param {{ model?: 'nano' | 'full', includeCropImage?: boolean }} options
 * @returns {Promise<{plates: Array<{plate: string, confidence: number, bbox: number[], crop_image: string | null}>, processing_time_ms: number, model: string}>}
 */
export async function detectPlate(imageBase64, options = {}) {
  const {
    model = 'nano',
    includeCropImage = true,
  } = options;

  return fetchJson('/detect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image: imageBase64,
      model,
      include_crop_image: includeCropImage,
    }),
  });
}

/**
 * GET /health — check if ALPR service is running.
 */
export async function checkAlprHealth() {
  return fetchJson('/health', {}, 5000);
}
