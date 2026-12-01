import { NextRequest, NextResponse } from 'next/server';
import {
  applyCorsHeaders,
  applySecurityHeaders,
  enforceRateLimit,
  handleCorsPreflight,
  isOriginAllowed,
} from '@/lib/security/middleware';
import { SESSION_COOKIE_NAME, verifyEdgeSessionCookie } from '@/lib/security/edge-session';

const PUBLIC_PAGE_PATHS = [
  '/login',
  '/register',
  '/privacy',
  '/terms',
  '/data-deletion',
  '/tg',
];

function isPublicPage(pathname: string): boolean {
  return PUBLIC_PAGE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith('/api/');
  const isTelegramMiniApp = pathname.startsWith('/tg');
  const origin = req.headers.get('origin');

  try {
    // 1. API Routes: CORS Allowlist + IP Rate Limiting
    if (isApi) {
      const isSameOrigin = Boolean(origin && origin === req.nextUrl.origin);

      if (req.method === 'OPTIONS') {
        if (isSameOrigin) {
          const res = new NextResponse(null, { status: 204 });
          applyCorsHeaders(res, origin, [req.nextUrl.origin]);
          return applySecurityHeaders(res);
        }
        return handleCorsPreflight(req);
      }

      if (origin && !isSameOrigin && !isOriginAllowed(origin)) {
        const forbidden = NextResponse.json(
          { error: 'Origin not allowed by CORS policy' },
          { status: 403 }
        );
        return applySecurityHeaders(forbidden);
      }

      const isAuthOrUpload =
        pathname.startsWith('/api/auth/') ||
        pathname.startsWith('/api/media/upload') ||
        pathname.startsWith('/api/tg/auth');
      const isWebhookOrCron =
        pathname.startsWith('/api/webhooks/') ||
        pathname.startsWith('/api/tg/webhook') ||
        pathname.startsWith('/api/meta/data-deletion') ||
        pathname.startsWith('/api/cron/');

      const rateLimitRes = enforceRateLimit(req, {
        windowMs: 60_000,
        maxRequests: isWebhookOrCron ? 300 : isAuthOrUpload ? 30 : 120,
        keyPrefix: isWebhookOrCron ? 'webhook' : isAuthOrUpload ? 'sensitive' : 'api',
      });
      if (rateLimitRes) {
        return applyCorsHeaders(
          rateLimitRes,
          origin,
          isSameOrigin ? [req.nextUrl.origin] : undefined
        );
      }

      const response = NextResponse.next();
      applySecurityHeaders(response);
      applyCorsHeaders(response, origin, isSameOrigin ? [req.nextUrl.origin] : undefined);
      return response;
    }

    // 2. Dashboard Page Route Protection (verify signed HttpOnly session cookie)
    const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const isAuthenticated = await verifyEdgeSessionCookie(sessionCookie);

    if (!isPublicPage(pathname) && !isAuthenticated) {
      const loginUrl = new URL('/login', req.nextUrl.origin);
      if (pathname !== '/') {
        loginUrl.searchParams.set('next', pathname);
      }
      const redirectRes = NextResponse.redirect(loginUrl);
      return applySecurityHeaders(redirectRes);
    }

    // Redirect already authenticated users away from /login or /register
    if ((pathname === '/login' || pathname === '/register') && isAuthenticated) {
      const homeRes = NextResponse.redirect(new URL('/', req.nextUrl.origin));
      return applySecurityHeaders(homeRes);
    }

    const response = NextResponse.next();
    applySecurityHeaders(response, { allowTelegramFrame: isTelegramMiniApp });
    return response;
  } catch (err) {
    console.error('[middleware] unexpected error:', err instanceof Error ? err.message : err);
    if (isApi) {
      const fallbackApi = NextResponse.next();
      return applySecurityHeaders(fallbackApi);
    }
    if (!isPublicPage(pathname)) {
      const loginUrl = new URL('/login', req.nextUrl.origin);
      return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }
    return applySecurityHeaders(NextResponse.next(), { allowTelegramFrame: isTelegramMiniApp });
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.json).*)',
  ],
};
