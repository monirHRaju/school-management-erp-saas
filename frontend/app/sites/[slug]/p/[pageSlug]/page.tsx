import { headers } from 'next/headers';
import { getPublicSitePage } from '@/lib/publicSiteApi';
import { CustomPageClient } from './CustomPageClient';

export default async function PublicCustomPage({
  params,
}: {
  params: Promise<{ slug: string; pageSlug: string }>;
}) {
  const { slug, pageSlug } = await params;
  const hdrs = await headers();
  const previewToken = hdrs.get('x-site-preview-token') || undefined;
  const page = await getPublicSitePage(slug, pageSlug, previewToken);

  return <CustomPageClient page={page} />;
}
