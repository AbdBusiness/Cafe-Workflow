import { cookies, headers } from 'next/headers';
import { createSignedToken, verifySignedToken } from './crypto';

export type SessionRole = 'owner' | 'staff';

export interface AppSession {
  role: SessionRole;
  tenantId: string;
  actorId: string;
  label: string;
}

const COOKIE_NAME = 'cafeflow_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

async function isHttpsRequest(): Promise<boolean> {
  const hdrs = await headers();
  const proto = hdrs.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return process.env.NODE_ENV === 'production';
}

export async function setSessionCookie(session: AppSession): Promise<void> {
  const token = createSignedToken(
    {
      role: session.role,
      tenantId: session.tenantId,
      actorId: session.actorId,
      label: session.label,
    },
    SESSION_TTL_MS
  );
  const secure = await isHttpsRequest();
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(requiredRole?: SessionRole): Promise<AppSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;
  const parsed = verifySignedToken(raw);
  if (!parsed) return null;

  const role = parsed.role;
  const tenantId = parsed.tenantId;
  const actorId = parsed.actorId;
  const label = parsed.label;
  if (
    (role !== 'owner' && role !== 'staff') ||
    typeof tenantId !== 'string' ||
    typeof actorId !== 'string' ||
    typeof label !== 'string'
  ) {
    return null;
  }

  if (requiredRole && role !== requiredRole) {
    return null;
  }

  return { role, tenantId, actorId, label };
}
