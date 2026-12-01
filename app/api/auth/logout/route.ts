import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookies,
  getAuthenticatedSession,
  getSupabaseAccessCookie,
} from '@/lib/security/auth';
import { getClientIp } from '@/lib/security/middleware';
import { createSupabaseAuthClient } from '@/backend/db/supabase';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/auth/logout
 * Calls Supabase `auth.signOut()` when an active Supabase session exists,
 * clears all HttpOnly session cookies, and writes an audit log entry.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const [session, accessToken] = await Promise.all([
    getAuthenticatedSession(),
    getSupabaseAccessCookie(),
  ]);

  if (accessToken) {
    try {
      const authClient = createSupabaseAuthClient(accessToken);
      await authClient?.auth.signOut();
    } catch {
      // Proceed with local cookie clearing even if upstream token already expired
    }
  }

  if (session?.sub) {
    await recordAuditLog({
      userId: session.sub,
      action: 'auth.logout',
      objectRef: session.sub,
      ipAddress: getClientIp(req),
    });
  }

  const res = NextResponse.json({ loggedOut: true });
  clearSessionCookies(res);
  return res;
}
