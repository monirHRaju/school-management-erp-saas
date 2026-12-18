export interface SuperAdmin {
  _id: string;
  email: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export type SubscriptionStatus = 'trial' | 'active' | 'grace_period' | 'expired' | 'suspended';
export type BillingCycle = 'monthly' | 'yearly' | 'lifetime';

export interface SubscriptionPlanFeatures {
  // Finance & Fees
  bulkFeeGeneration: boolean;
  incomeExpenseTracking: boolean;
  autoIncomeTracking: boolean;
  customFeeCategories: boolean;
  // Academics & Communication
  examsAndResults: boolean;
  homeworkModule: boolean;
  schoolNotices: boolean;
  admitCardsAndIds: boolean;
  // Users & Portals
  multipleRoles: boolean;
  guardianAccess: boolean;
  // Messaging & Reports
  smsNotifications: boolean;
  autoSmsAlerts: boolean;
  exportReports: boolean;
  bulkStudentImport: boolean;
  // Branding & Customization
  customBranding: boolean;
  customStudentId: boolean;
  website: boolean;
}

export interface SubscriptionPlanLimits {
  maxStudents: number;
  maxStaff: number;
  maxAdmins?: number;
  maxTeachers: number;
  maxGuardians: number | null;
  maxClasses: number;
  maxExamsPerSession: number;
  maxBulkImportRows: number;
  maxPhotoUploadsMb: number;
  maxMonthlySmsSends: number;
}

export interface SubscriptionPlanSettingDefaults {
  autoSmsOnAbsent: boolean;
  autoSmsOnFeeGenerate: boolean;
  autoSmsOnPayment: boolean;
  guardianShowFees: boolean;
  guardianShowAttendance: boolean;
  guardianShowResults: boolean;
  guardianShowHomework: boolean;
  invoiceShowLogo: boolean;
  allowPartialPayments: boolean;
  attendanceEditWindowDays: number;
}

export interface SubscriptionPlan {
  _id: string;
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
  trialDays?: number;
  gracePeriodDays?: number;
  monthlyBonusSms?: number;
  maxStudents: number;  // -1 = unlimited
  maxAdmins: number;    // -1 = unlimited
  limits?: SubscriptionPlanLimits;
  features: SubscriptionPlanFeatures;
  settingDefaults?: SubscriptionPlanSettingDefaults;
  isActive: boolean;
  isPublic?: boolean;
  mostPopular: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CustomLimits {
  maxStudents: number | null;
  maxAdmins: number | null;
  maxStaff?: number | null;
  maxTeachers?: number | null;
  maxGuardians?: number | null;
  maxClasses?: number | null;
  maxExamsPerSession?: number | null;
  maxBulkImportRows?: number | null;
  maxPhotoUploadsMb?: number | null;
  maxMonthlySmsSends?: number | null;
}

export interface UsageBucket {
  used: number;
  max: number;
  unlimited: boolean;
  remaining?: number | null;
}

export interface UsageInfo {
  students: UsageBucket;
  totalStudents?: number;
  admins: UsageBucket;
  staff?: UsageBucket;
  teachers?: UsageBucket;
  guardians?: UsageBucket;
  classes?: UsageBucket;
  exams?: UsageBucket;
  monthlySmsSent?: UsageBucket;
}

export interface TenantEntitlements {
  schoolId?: string;
  plan_slug: string;
  plan_name?: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  isSuspended: boolean;
  isExpired: boolean;
  isInGracePeriod: boolean;
  isReadOnly: boolean;
  daysLeft: number | null;
  graceDaysLeft: number | null;
  subscription_expiry?: string | null;
  grace_period_ends_at?: string | null;
  suspensionReason?: string;
  limits: SubscriptionPlanLimits;
  overriddenLimits?: string[];
  features: SubscriptionPlanFeatures;
  overriddenFeatures?: string[];
  custom_features?: Record<string, boolean>;
  effectiveSettings: Record<string, boolean | number | string>;
  settingLocks: Record<string, { locked: boolean; requiredFeatures?: string[]; maxAllowed?: number }>;
  usage?: UsageInfo;
}

export interface SchoolWithCounts {
  _id: string;
  name: string;
  slug: string;
  contact?: string;
  plan_slug: string;
  billing_cycle?: BillingCycle;
  subscription_status?: SubscriptionStatus;
  subscription_started_at?: string;
  subscription_expiry?: string;
  grace_period_ends_at?: string;
  suspension_reason?: string;
  sms_balance?: number;
  custom_limits?: CustomLimits;
  custom_features?: Record<string, boolean>;
  settings?: Record<string, unknown>;
  userCount: number;
  studentCount: number;
  websiteEnabled?: boolean;
  websitePublished?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolUser {
  _id: string;
  name: string;
  email: string;
  role: 'admin' | 'staff' | 'accountant' | 'teacher' | 'guardian';
  phone?: string;
  status?: 'active' | 'inactive';
}

export interface SchoolDetail {
  school: SchoolWithCounts;
  users: SchoolUser[];
  studentCount: number;
  entitlements?: TenantEntitlements | null;
  siteSettings?: { isPublished: boolean; template?: string; primaryColor?: string } | null;
}

export interface SubscriptionOrder {
  _id: string;
  school_id: string;
  school?: {
    _id: string;
    name: string;
    slug: string;
    plan_slug?: string;
    subscription_status?: SubscriptionStatus;
    subscription_expiry?: string;
  } | null;
  requested_plan_slug: string;
  plan_name?: string;
  billing_cycle: 'monthly' | 'yearly';
  duration_months: number;
  amount: number;
  currency: string;
  payment_method: 'bkash' | 'nagad' | 'rocket' | 'bank' | 'manual';
  sender_last4?: string | null;
  manual_trxid?: string | null;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note?: string | null;
  reject_reason?: string | null;
  reviewed_at?: string | null;
  createdAt: string;
}

export interface SubscriptionLogEntry {
  _id: string;
  school_id: string;
  action: string;
  from_plan?: string | null;
  to_plan?: string | null;
  actor_type: 'super_admin' | 'school_admin' | 'system';
  actor_name?: string;
  note?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface SAStats {
  totalSchools: number;
  totalStudents: number;
  totalUsers: number;
  newSchoolsLast30Days: number;
  planBreakdown: Record<string, number>;
  statusBreakdown?: Record<string, number>;
  pendingSubscriptionOrders?: number;
  estimatedMrr?: number;
}

export interface SubscriptionInfo {
  plan: SubscriptionPlan | null;
  plan_slug: string;
  billing_cycle?: BillingCycle;
  status?: SubscriptionStatus;
  isSuspended?: boolean;
  isExpired?: boolean;
  isInGracePeriod?: boolean;
  isReadOnly?: boolean;
  daysLeft?: number | null;
  graceDaysLeft?: number | null;
  subscription_expiry?: string;
  grace_period_ends_at?: string | null;
  custom_limits?: CustomLimits;
  effective_limits: SubscriptionPlanLimits;
  overridden_limits?: string[];
  effective_features?: SubscriptionPlanFeatures;
  overridden_features?: string[];
  effective_settings?: Record<string, boolean | number | string>;
  setting_locks?: Record<string, { locked: boolean; requiredFeatures?: string[]; maxAllowed?: number }>;
}
