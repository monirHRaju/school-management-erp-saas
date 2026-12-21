import type { SubscriptionPlanFeatures, SubscriptionPlanLimits } from '@/types/superAdmin';

export interface PublicPlan {
  _id?: string;
  name: string;
  slug: string;
  description?: string;
  badgeText?: string;
  price: number;
  currency: string;
  pricing?: {
    monthly: number;
    yearly: number;
    currency: string;
  };
  monthlyBonusSms?: number;
  maxStudents: number;
  maxAdmins: number;
  limits?: Partial<SubscriptionPlanLimits>;
  features: Partial<SubscriptionPlanFeatures>;
  mostPopular?: boolean;
  order?: number;
}

export const FALLBACK_PUBLIC_PLANS: PublicPlan[] = [
  {
    name: 'Free',
    slug: 'free',
    description: 'ছোট প্রতিষ্ঠান ও শুরুর জন্য মৌলিক শিক্ষার্থী, ফি ও হাজিরা ব্যবস্থাপনা।',
    badgeText: 'শুরু করার জন্য',
    price: 0,
    currency: 'BDT',
    pricing: { monthly: 0, yearly: 0, currency: 'BDT' },
    monthlyBonusSms: 0,
    maxStudents: 50,
    maxAdmins: 1,
    limits: {
      maxStudents: 50,
      maxStaff: 1,
      maxTeachers: 0,
      maxGuardians: 50,
      maxClasses: 8,
      maxExamsPerSession: 2,
      maxBulkImportRows: 0,
      maxPhotoUploadsMb: 25,
      maxMonthlySmsSends: 0,
    },
    features: {
      bulkFeeGeneration: false,
      incomeExpenseTracking: false,
      autoIncomeTracking: false,
      customFeeCategories: false,
      examsAndResults: false,
      homeworkModule: false,
      schoolNotices: false,
      admitCardsAndIds: false,
      multipleRoles: false,
      guardianAccess: false,
      smsNotifications: false,
      autoSmsAlerts: false,
      exportReports: false,
      bulkStudentImport: false,
      customBranding: false,
      customStudentId: false,
      website: false,
    },
    mostPopular: false,
    order: 0,
  },
  {
    name: 'Standard',
    slug: 'standard',
    description: 'পরীক্ষা, ফলাফল, অভিভাবক পোর্টাল, আয়-ব্যয় ও SMS-সহ পূর্ণাঙ্গ পরিচালনা।',
    badgeText: 'সবচেয়ে জনপ্রিয়',
    price: 700,
    currency: 'BDT',
    pricing: { monthly: 700, yearly: 7000, currency: 'BDT' },
    monthlyBonusSms: 100,
    maxStudents: 250,
    maxAdmins: 3,
    limits: {
      maxStudents: 250,
      maxStaff: 3,
      maxTeachers: 10,
      maxGuardians: 250,
      maxClasses: 20,
      maxExamsPerSession: 10,
      maxBulkImportRows: 100,
      maxPhotoUploadsMb: 250,
      maxMonthlySmsSends: 2000,
    },
    features: {
      bulkFeeGeneration: true,
      incomeExpenseTracking: true,
      autoIncomeTracking: true,
      customFeeCategories: true,
      examsAndResults: true,
      homeworkModule: true,
      schoolNotices: true,
      admitCardsAndIds: true,
      multipleRoles: true,
      guardianAccess: true,
      smsNotifications: true,
      autoSmsAlerts: false,
      exportReports: false,
      bulkStudentImport: true,
      customBranding: true,
      customStudentId: false,
      website: false,
    },
    mostPopular: true,
    order: 1,
  },
  {
    name: 'Pro',
    slug: 'pro',
    description: 'আনলিমিটেড স্টাফ, অটো SMS অ্যালার্ট, রিপোর্ট এক্সপোর্ট ও নিজস্ব স্কুল ওয়েবসাইট।',
    badgeText: 'সম্পূর্ণ পাওয়ার',
    price: 1200,
    currency: 'BDT',
    pricing: { monthly: 1200, yearly: 12000, currency: 'BDT' },
    monthlyBonusSms: 300,
    maxStudents: 800,
    maxAdmins: -1,
    limits: {
      maxStudents: 800,
      maxStaff: -1,
      maxTeachers: -1,
      maxGuardians: -1,
      maxClasses: -1,
      maxExamsPerSession: -1,
      maxBulkImportRows: -1,
      maxPhotoUploadsMb: -1,
      maxMonthlySmsSends: -1,
    },
    features: {
      bulkFeeGeneration: true,
      incomeExpenseTracking: true,
      autoIncomeTracking: true,
      customFeeCategories: true,
      examsAndResults: true,
      homeworkModule: true,
      schoolNotices: true,
      admitCardsAndIds: true,
      multipleRoles: true,
      guardianAccess: true,
      smsNotifications: true,
      autoSmsAlerts: true,
      exportReports: true,
      bulkStudentImport: true,
      customBranding: true,
      customStudentId: true,
      website: true,
    },
    mostPopular: false,
    order: 2,
  },
];

export async function fetchPublicPlans(): Promise<PublicPlan[]> {
  const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');
  try {
    const res = await fetch(`${baseUrl}/api/subscription/public-plans`, {
      cache: 'no-store',
    });
    if (!res.ok) return FALLBACK_PUBLIC_PLANS;
    const json = await res.json();
    if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
      return json.data;
    }
  } catch {
    // Fall back to canonical default plans when API is unreachable
  }
  return FALLBACK_PUBLIC_PLANS;
}
