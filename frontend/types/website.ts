export type SiteTemplate = 'modern-academic' | 'classic-editorial';
export type SiteLang = 'bn' | 'en';

export interface SiteSectionConfig {
  key: string;
  enabled: boolean;
  order: number;
  title: string;
  titleBn: string;
}

export interface SiteSettingsData {
  _id?: string;
  isPublished: boolean;
  template: SiteTemplate;
  primaryColor: string;
  accentColor: string;
  defaultLanguage: SiteLang;
  tagline: string;
  taglineBn: string;
  logoUrl: string;
  faviconUrl: string;
  topbarNotice: {
    enabled: boolean;
    text: string;
    textBn: string;
    link: string;
  };
  instituteCodes: {
    eiin: string;
    instituteCode: string;
    centerCode: string;
    estdYear: string;
  };
  about: {
    title: string;
    titleBn: string;
    summary: string;
    summaryBn: string;
    body: string;
    bodyBn: string;
    imageUrl: string;
  };
  contact: {
    address: string;
    addressBn: string;
    phones: string[];
    email: string;
    officeHours: string;
    mapEmbedUrl: string;
  };
  social: {
    facebook: string;
    youtube: string;
    whatsapp: string;
    twitter: string;
  };
  seo: {
    title: string;
    description: string;
    ogImageUrl: string;
  };
  statsConfig?: {
    autoSyncFromErp: boolean;
    customTotalStudents: number | null;
    customTotalTeachers: number | null;
    customTotalStaff: number | null;
    classWiseStats: { className: string; count: number }[];
  };
  sections: SiteSectionConfig[];
  footerText: string;
  footerTextBn: string;
}

export interface SiteSlideItem {
  _id: string;
  imageUrl: string;
  title: string;
  titleBn: string;
  subtitle: string;
  subtitleBn: string;
  ctaLabel: string;
  ctaUrl: string;
  order: number;
  isActive: boolean;
}

export type SitePersonType =
  | 'headMessage'
  | 'chairmanMessage'
  | 'teacher'
  | 'committee'
  | 'staff'
  | 'topStudent';

export interface SitePersonItem {
  _id: string;
  type: SitePersonType;
  name: string;
  nameBn: string;
  designation: string;
  designationBn: string;
  photoUrl: string;
  message: string;
  messageBn: string;
  qualification: string;
  department: string;
  phone?: string;
  email?: string;
  tenure: string;
  className: string;
  roll: string;
  achievement: string;
  social: {
    facebook?: string;
    whatsapp?: string;
    email?: string;
  };
  order: number;
  isActive?: boolean;
}

export type SitePostType = 'notice' | 'news' | 'event';

export interface SitePostItem {
  _id: string;
  type: SitePostType;
  title: string;
  titleBn: string;
  slug: string;
  summary: string;
  summaryBn: string;
  body: string;
  bodyBn: string;
  coverImageUrl: string;
  attachmentUrl: string;
  attachmentName: string;
  authorName: string;
  isPinned: boolean;
  isPublished?: boolean;
  publishedAt: string;
}

export interface SiteGalleryEntry {
  _id: string;
  mediaType: 'photo' | 'video';
  album: string;
  title: string;
  titleBn: string;
  caption: string;
  captionBn: string;
  imageUrl: string;
  videoUrl: string;
  order?: number;
  isActive?: boolean;
}

export interface SiteLinkEntry {
  _id: string;
  group: 'important' | 'useful' | 'footer';
  label: string;
  labelBn: string;
  url: string;
  openInNewTab: boolean;
  order?: number;
  isActive?: boolean;
}

export interface SitePageEntry {
  _id: string;
  title: string;
  titleBn: string;
  slug: string;
  body: string;
  bodyBn: string;
  coverImageUrl: string;
  showInMenu: boolean;
  menuGroup: '' | 'about' | 'academic' | 'admission' | 'administration' | 'info';
  order: number;
  isPublished?: boolean;
}

export interface PublicSiteBundle {
  school: {
    name: string;
    nameBn: string;
    slug: string;
    logoUrl: string;
    contact: string;
    address: string;
  };
  settings: SiteSettingsData;
  slides: SiteSlideItem[];
  people: {
    headMessages: SitePersonItem[];
    teachers: SitePersonItem[];
    committee: SitePersonItem[];
    staff: SitePersonItem[];
    topStudents: SitePersonItem[];
  };
  notices: SitePostItem[];
  news: SitePostItem[];
  gallery: SiteGalleryEntry[];
  links: {
    important: SiteLinkEntry[];
    useful: SiteLinkEntry[];
    footer: SiteLinkEntry[];
  };
  menuPages: Pick<SitePageEntry, '_id' | 'title' | 'titleBn' | 'slug' | 'menuGroup' | 'order'>[];
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalStaff: number;
    totalClasses: number;
    classWise: { className: string; count: number }[];
  };
}
