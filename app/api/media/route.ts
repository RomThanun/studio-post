import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { listUserMedia } from '@/backend/db/repository';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const items = await listUserMedia(auth.session.sub);
  return NextResponse.json({ items });
}
