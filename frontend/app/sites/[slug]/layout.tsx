import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getPublicSiteBundle } from '@/lib/publicSiteApi';
import { SiteProvider } from '@/components/public-site/SiteProvider';
import { SiteHeader } from '@/components/public-site/SiteHeader';
import { SiteFooter } from '@/components/public-site/SiteFooter';
import { SiteUnavailable } from '@/components/public-site/SiteUnavailable';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hdrs = await headers();
  const previewToken = hdrs.get('x-site-preview-token') || undefined;
  const bundle = await getPublicSiteBundle(slug, previewToken);

  if (!bundle) {
    return { title: 'Website Not Available' };
  }

  const title = bundle.settings.seo?.title || bundle.school.nameBn || bundle.school.name;
  const description =
    bundle.settings.seo?.description ||
    bundle.settings.taglineBn ||
    bundle.settings.tagline ||
    `Official website of ${bundle.school.name}`;
  const ogImg = bundle.settings.seo?.ogImageUrl || bundle.settings.logoUrl;

  return {
    title: {
      default: title,
      template: `%s | ${bundle.school.name}`,
    },
    description,
    openGraph: {
      title,
      description,
      images: ogImg ? [{ url: ogImg }] : undefined,
    },
  };
}

export default async function PublicSiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hdrs = await headers();
  const previewToken = hdrs.get('x-site-preview-token') || undefined;
  const isSubdomainRequest = hdrs.get('x-school-slug')?.toLowerCase() === slug.toLowerCase();
  const basePath = isSubdomainRequest ? '' : `/sites/${slug}`;

  const bundle = await getPublicSiteBundle(slug, previewToken);
  if (!bundle) {
    return <SiteUnavailable slug={slug} />;
  }

  return (
    <SiteProvider bundle={bundle} basePath={basePath} previewToken={previewToken}>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </SiteProvider>
  );
}
