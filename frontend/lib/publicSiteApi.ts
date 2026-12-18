import type {
  PublicSiteBundle,
  SiteGalleryEntry,
  SitePageEntry,
  SitePersonItem,
  SitePersonType,
  SitePostItem,
  SitePostType,
} from '@/types/website';

const getApiBase = () =>
  (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');

async function fetchPublic<T>(path: string, previewToken?: string): Promise<T | null> {
  const qs = previewToken ? `${path.includes('?') ? '&' : '?'}previewToken=${encodeURIComponent(previewToken)}` : '';
  try {
    const res = await fetch(`${getApiBase()}/api/public/site${path}${qs}`, {
      next: previewToken ? { revalidate: 0 } : { revalidate: 30 },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { success?: boolean; data?: T };
    if (!json.success || !json.data) return null;
    return json.data;
  } catch {
    return null;
  }
}

export async function getPublicSiteBundle(slug: string, previewToken?: string): Promise<PublicSiteBundle | null> {
  return fetchPublic<PublicSiteBundle>(`/${encodeURIComponent(slug)}`, previewToken);
}

export async function getPublicSitePosts(
  slug: string,
  opts: { type?: SitePostType; page?: number; limit?: number; previewToken?: string } = {}
): Promise<{ data: SitePostItem[]; total: number; page: number; totalPages: number } | null> {
  const params = new URLSearchParams();
  if (opts.type) params.set('type', opts.type);
  if (opts.page) params.set('page', String(opts.page));
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.previewToken) params.set('previewToken', opts.previewToken);

  try {
    const res = await fetch(
      `${getApiBase()}/api/public/site/${encodeURIComponent(slug)}/posts?${params.toString()}`,
      { next: opts.previewToken ? { revalidate: 0 } : { revalidate: 30 } }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success?: boolean;
      data?: SitePostItem[];
      total?: number;
      page?: number;
      totalPages?: number;
    };
    if (!json.success || !json.data) return null;
    return {
      data: json.data,
      total: json.total ?? json.data.length,
      page: json.page ?? 1,
      totalPages: json.totalPages ?? 1,
    };
  } catch {
    return null;
  }
}

export async function getPublicSitePost(
  slug: string,
  postSlug: string,
  previewToken?: string
): Promise<SitePostItem | null> {
  return fetchPublic<SitePostItem>(
    `/${encodeURIComponent(slug)}/posts/${encodeURIComponent(postSlug)}`,
    previewToken
  );
}

export async function getPublicSitePage(
  slug: string,
  pageSlug: string,
  previewToken?: string
): Promise<SitePageEntry | null> {
  return fetchPublic<SitePageEntry>(
    `/${encodeURIComponent(slug)}/pages/${encodeURIComponent(pageSlug)}`,
    previewToken
  );
}

export async function getPublicSitePeople(
  slug: string,
  type?: SitePersonType,
  previewToken?: string
): Promise<SitePersonItem[] | null> {
  const q = type ? `?type=${encodeURIComponent(type)}` : '';
  return fetchPublic<SitePersonItem[]>(`/${encodeURIComponent(slug)}/people${q}`, previewToken);
}

export async function getPublicSiteGallery(
  slug: string,
  opts: { mediaType?: 'photo' | 'video'; album?: string; previewToken?: string } = {}
): Promise<SiteGalleryEntry[] | null> {
  const params = new URLSearchParams();
  if (opts.mediaType) params.set('mediaType', opts.mediaType);
  if (opts.album) params.set('album', opts.album);
  const q = params.toString() ? `?${params.toString()}` : '';
  return fetchPublic<SiteGalleryEntry[]>(`/${encodeURIComponent(slug)}/gallery${q}`, opts.previewToken);
}
