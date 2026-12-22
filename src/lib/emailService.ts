import { getCurrentIdToken } from './firebase';

export type ServerEmailProvider = 'resend' | 'brevo' | 'none';

export interface ServerEmailStatus {
  configured: boolean;
  provider: ServerEmailProvider;
}

export async function fetchServerEmailStatus(): Promise<ServerEmailStatus> {
  try {
    const res = await fetch('/api/email/status', { method: 'GET' });
    if (!res.ok) {
      return { configured: false, provider: 'none' };
    }
    const data = (await res.json()) as {
      configured?: unknown;
      provider?: unknown;
    };
    const provider: ServerEmailProvider =
      data.provider === 'resend' || data.provider === 'brevo' ? data.provider : 'none';
    return {
      configured: Boolean(data.configured) && provider !== 'none',
      provider,
    };
  } catch {
    return { configured: false, provider: 'none' };
  }
}

export async function sendEmailViaServer(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<void> {
  const idToken = await getCurrentIdToken();
  if (!idToken) {
    throw new Error('SERVER_AUTH_REQUIRED');
  }

  const res = await fetch('/api/email/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      to: params.to,
      subject: params.subject,
      body: params.body,
    }),
  });

  if (res.ok) return;

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  };
  if (data.error) {
    throw new Error(data.error);
  }
  throw new Error(data.message || `Imeshindikana kutuma barua pepe (${res.status}).`);
}
