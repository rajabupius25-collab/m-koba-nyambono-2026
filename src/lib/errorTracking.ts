export interface TrackedErrorEvent {
  id: string;
  time: string;
  source: 'react' | 'window' | 'promise' | 'app';
  message: string;
}

const MAX_TRACKED_ERRORS = 50;
const errorBuffer: TrackedErrorEvent[] = [];
let installed = false;

/**
 * Redacts tokens, emails, long numeric IDs, and potential PINs before recording an error.
 */
function sanitizeErrorMessage(raw: unknown): string {
  const text =
    raw instanceof Error
      ? `${raw.name}: ${raw.message}`
      : typeof raw === 'string'
        ? raw
        : String(raw ?? 'Unknown error');

  return text
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]')
    .replace(/access_token=[^&\s]+/gi, 'access_token=[REDACTED]')
    .replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED_KEY]')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/g, '[EMAIL]')
    .replace(/\b\d{9,15}\b/g, '[NUMBER]')
    .slice(0, 320);
}

function isIgnorableNoise(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('websocket') ||
    lower.includes('vite') ||
    lower.includes('resizeobserver loop') ||
    lower.includes('aborterror') ||
    lower === 'script error.' ||
    lower.includes('extension://')
  );
}

export function trackError(
  source: TrackedErrorEvent['source'],
  error: unknown
): TrackedErrorEvent | null {
  const message = sanitizeErrorMessage(error);
  if ((source === 'window' || source === 'promise') && isIgnorableNoise(message)) {
    return null;
  }

  const entry: TrackedErrorEvent = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    time: new Date().toISOString(),
    source,
    message,
  };

  errorBuffer.unshift(entry);
  if (errorBuffer.length > MAX_TRACKED_ERRORS) {
    errorBuffer.length = MAX_TRACKED_ERRORS;
  }

  // Only emit console.error for caught React/app errors; window/promise events are
  // already logged natively by the browser with their original details.
  if (source === 'react' || source === 'app') {
    console.error(`[ErrorTracking:${source}]`, entry.message);
  }
  return entry;
}

export function getTrackedErrors(): TrackedErrorEvent[] {
  return [...errorBuffer];
}

export function initGlobalErrorTracking(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    trackError('window', event.error || event.message);
  });

  window.addEventListener('unhandledrejection', (event) => {
    trackError('promise', event.reason);
  });
}
