import { NextResponse, type NextRequest } from 'next/server';
import { extractSubdomain } from '@/lib/subdomain';

const STATIC_EXT_RE = /\.(?:ico|png|jpg|jpeg|gif|webp|svg|css|js|map|woff|woff2|ttf|txt|xml|json)$/i;

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  const requestHeaders = new Headers(req.headers);
  const previewToken = searchParams.get('previewToken');
  if (previewToken) {
    requestHeaders.set('x-site-preview-token', previewToken);
  }

  if (pathname.startsWith('/sites')) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const host = req.headers.get('host');
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || '';
  const subdomain = extractSubdomain(host, rootDomain);

  if (!subdomain) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.pathname = `/sites/${subdomain}${pathname === '/' ? '' : pathname}`;
  requestHeaders.set('x-school-slug', subdomain);

  return NextResponse.rewrite(url, {
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
