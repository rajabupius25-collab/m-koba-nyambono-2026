import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

// Read public Firebase projectId from firebase-applet-config.json
function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const BOOTSTRAP_ADMIN_EMAIL = 'rajabupius25@gmail.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache = { certs: {}, expiresAt: 0 };

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('CERT_FETCH_FAILED');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 86400) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  certCache = {
    certs,
    expiresAt: Date.now() + Math.max(maxAgeSec - 60, 60) * 1000,
  };
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function base64UrlDecode(input: string): Buffer {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(normalized, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  if (!FIREBASE_PROJECT_ID || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== expectedIss) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.iat || payload.iat > nowSec + 300) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const isValidSig = verifier.verify(cert, base64UrlDecode(parts[2]));
    if (!isValidSig) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return null;
  }
}

type EmailProvider = 'resend' | 'brevo' | 'none';

function getEmailConfig(): {
  provider: EmailProvider;
  apiKey: string;
  from: string;
  fromName: string;
  configured: boolean;
} {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || '').replace(/[\r\n]/g, '').trim();
  const fromName =
    (process.env.EMAIL_FROM_NAME || 'M-KOBA Nyambono (NYASECO)')
      .replace(/[\r\n]/g, '')
      .trim()
      .slice(0, 80) || 'M-KOBA Nyambono';

  if (resendKey && from) {
    return { provider: 'resend', apiKey: resendKey, from, fromName, configured: true };
  }
  if (brevoKey && from) {
    return { provider: 'brevo', apiKey: brevoKey, from, fromName, configured: true };
  }
  return { provider: 'none', apiKey: '', from, fromName, configured: false };
}

function getAllowedSenders(): Set<string> {
  const allowed = new Set<string>([BOOTSTRAP_ADMIN_EMAIL.toLowerCase()]);
  const raw = (process.env.EMAIL_ALLOWED_SENDERS || '').trim();
  if (raw) {
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) allowed.add(cleaned);
    }
  }
  return allowed;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

// Simple in-memory sliding window rate limit (per uid, max 60 emails / 15 min)
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 60;
const sendCounts = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const history = (sendCounts.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (history.length >= RATE_LIMIT_MAX) {
    sendCounts.set(key, history);
    return true;
  }
  history.push(now);
  sendCounts.set(key, history);
  return false;
}

function stripHeaderBreaks(val: string): string {
  return val.replace(/[\r\n]+/g, ' ').trim();
}

function logSecurityEvent(
  event: string,
  meta?: Record<string, string | number | boolean>
): void {
  const payload = {
    ts: new Date().toISOString(),
    event,
    ...(meta || {}),
  };
  console.log(JSON.stringify(payload));
}

// Lightweight per-IP rate limit for /api/* (120 req / 15 min)
const API_RATE_MAX = 120;
const apiCounts = new Map<string, number[]>();

function isApiRateLimited(ip: string): boolean {
  const now = Date.now();
  if (apiCounts.size > 2000) {
    for (const [k, list] of apiCounts.entries()) {
      const alive = list.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (alive.length === 0) apiCounts.delete(k);
      else apiCounts.set(k, alive);
    }
  }
  const history = (apiCounts.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (history.length >= API_RATE_MAX) {
    apiCounts.set(ip, history);
    return true;
  }
  history.push(now);
  apiCounts.set(ip, history);
  return false;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline HTTP security headers (iframe-compatible for preview environments)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (IS_PROD) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Global /api rate limit to deter abuse & brute-force probing
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const clientIp = req.ip || 'unknown';
    if (isApiRateLimited(clientIp)) {
      logSecurityEvent('api_rate_limited', { path: req.path });
      res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: 'Maombi yamezidi kikomo cha muda. Subiri kidogo kabla ya kujaribu tena.',
      });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Health & email configuration status (no secrets exposed)
  app.get('/api/email/status', (_req: Request, res: Response) => {
    const cfg = getEmailConfig();
    res.json({
      configured: cfg.configured,
      provider: cfg.provider,
    });
  });

  // Server-side automated email relay (requires verified Firebase leader token)
  app.post('/api/email/send', async (req: Request, res: Response) => {
    const cfg = getEmailConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error: 'EMAIL_SERVICE_NOT_CONFIGURED',
        message: 'Huduma ya barua pepe ya server haijawekwa bado (RESEND_API_KEY/BREVO_API_KEY na EMAIL_FROM).',
      });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch) {
      logSecurityEvent('email_auth_denied', { reason: 'missing_token' });
      res.status(401).json({
        error: 'AUTH_REQUIRED',
        message: 'Tafadhali ingia kwenye akaunti ya kiongozi yenye email kwanza.',
      });
      return;
    }

    const user = await verifyFirebaseIdToken(bearerMatch[1].trim());
    if (!user) {
      logSecurityEvent('email_auth_denied', { reason: 'invalid_token' });
      res.status(401).json({
        error: 'INVALID_TOKEN',
        message: 'Muda wa uthibitisho umeisha. Tafadhali ingia tena.',
      });
      return;
    }

    if (!user.email || !user.emailVerified) {
      logSecurityEvent('email_auth_denied', { reason: 'email_unverified', uid: user.uid });
      res.status(403).json({
        error: 'EMAIL_NOT_VERIFIED',
        message: 'Thibitisha barua pepe yako kwanza kabla ya kutuma ujumbe kupitia server.',
      });
      return;
    }

    const allowedSenders = getAllowedSenders();
    if (!allowedSenders.has(user.email)) {
      logSecurityEvent('email_auth_denied', { reason: 'sender_not_allowed', uid: user.uid });
      res.status(403).json({
        error: 'SENDER_NOT_AUTHORIZED',
        message: 'Akaunti hii haina ruhusa ya kutuma barua pepe kupitia server. Wasiliana na mwenyekiti.',
      });
      return;
    }

    if (isRateLimited(user.uid)) {
      logSecurityEvent('email_rate_limited', { uid: user.uid });
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Umefikia kikomo cha muda cha kutuma barua pepe. Jaribu tena baada ya dakika chache.',
      });
      return;
    }

    const body = req.body as { to?: unknown; subject?: unknown; body?: unknown } | undefined;
    const to = typeof body?.to === 'string' ? stripHeaderBreaks(body.to) : '';
    const subject = typeof body?.subject === 'string' ? stripHeaderBreaks(body.subject).slice(0, 200) : '';
    const text = typeof body?.body === 'string' ? body.body.trim().slice(0, 10000) : '';

    if (!isValidEmail(to)) {
      res.status(400).json({ error: 'INVALID_RECIPIENT', message: 'Barua pepe ya mpokeaji si sahihi.' });
      return;
    }
    if (!subject) {
      res.status(400).json({ error: 'INVALID_SUBJECT', message: 'Kichwa cha barua pepe kinahitajika.' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'INVALID_BODY', message: 'Ujumbe wa barua pepe unahitajika.' });
      return;
    }

    try {
      if (cfg.provider === 'resend') {
        const upstream = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `${cfg.fromName} <${cfg.from}>`,
            to: [to],
            subject,
            text,
          }),
        });
        if (!upstream.ok) {
          console.error('Email provider rejected request:', cfg.provider, upstream.status);
          res.status(502).json({
            error: 'PROVIDER_ERROR',
            message: 'Huduma ya kutuma barua pepe imekataa ombi hili. Kagua EMAIL_FROM na API key.',
          });
          return;
        }
      } else if (cfg.provider === 'brevo') {
        const upstream = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': cfg.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: { name: cfg.fromName, email: cfg.from },
            to: [{ email: to }],
            subject,
            textContent: text,
          }),
        });
        if (!upstream.ok) {
          console.error('Email provider rejected request:', cfg.provider, upstream.status);
          res.status(502).json({
            error: 'PROVIDER_ERROR',
            message: 'Huduma ya kutuma barua pepe imekataa ombi hili. Kagua EMAIL_FROM na API key.',
          });
          return;
        }
      }

      logSecurityEvent('email_sent', { provider: cfg.provider, uid: user.uid });
      res.json({ ok: true, provider: cfg.provider });
    } catch {
      logSecurityEvent('email_network_error', { provider: cfg.provider });
      res.status(502).json({
        error: 'NETWORK_ERROR',
        message: 'Hitilafu ya mtandao wakati wa kutuma barua pepe kupitia server.',
      });
    }
  });

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'NOT_FOUND' });
  });

  // Safe global error handler — never expose internal stack traces to callers
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const isSyntaxErr = err instanceof SyntaxError;
    logSecurityEvent(isSyntaxErr ? 'bad_json_request' : 'unhandled_server_error', {
      path: req.path,
    });
    if (res.headersSent) return;
    res.status(isSyntaxErr ? 400 : 500).json({
      error: isSyntaxErr ? 'INVALID_REQUEST' : 'SERVER_ERROR',
      message: isSyntaxErr
        ? 'Taarifa zilizotumwa hazipo katika muundo sahihi.'
        : 'Hitilafu ya ndani imetokea. Tafadhali jaribu tena baadaye.',
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

void createServer();
