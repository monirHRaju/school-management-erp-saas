import { headers } from 'next/headers';
import { getPublicSitePost } from '@/lib/publicSiteApi';
import { PostDetailClient } from './PostDetailClient';

export default async function PublicPostDetailPage({
  params,
}: {
  params: Promise<{ slug: string; postSlug: string }>;
}) {
  const { slug, postSlug } = await params;
  const hdrs = await headers();
  const previewToken = hdrs.get('x-site-preview-token') || undefined;
  const post = await getPublicSitePost(slug, postSlug, previewToken);

  return <PostDetailClient post={post} />;
}
