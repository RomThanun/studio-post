import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { listAuditLogsForUser } from '@/backend/db/repository';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const logs = await listAuditLogsForUser(auth.session.sub);
  return NextResponse.json({ logs });
}
