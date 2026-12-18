import { NextResponse } from 'next/server';
import { getPublicSiteBundle } from '@/lib/publicSiteApi';

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'localhost:3000';
  const proto = rootDomain.includes('localhost') ? 'http' : 'https';
  const origin = `${proto}://${slug}.${rootDomain}`;

  const bundle = await getPublicSiteBundle(slug);
  if (!bundle) {
    return new NextResponse('Not found', { status: 404 });
  }

  const urls = [
    `${origin}/`,
    `${origin}/notices`,
    `${origin}/teachers`,
    `${origin}/committee`,
    `${origin}/gallery`,
    `${origin}/contact`,
    ...bundle.menuPages.map((p) => `${origin}/p/${p.slug}`),
    ...bundle.notices.map((n) => `${origin}/notices/${n.slug}`),
    ...bundle.news.map((n) => `${origin}/notices/${n.slug}`),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>`;

  return new NextResponse(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
