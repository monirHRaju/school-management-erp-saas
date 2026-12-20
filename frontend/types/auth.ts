import type { TenantEntitlements, SubscriptionStatus } from './superAdmin';

export interface User {
  _id: string;
  school_id: string;
  email?: string;
  phone?: string;
  name: string;
  role: 'admin' | 'staff' | 'accountant' | 'guardian' | 'teacher';
  student_ids?: string[];
  mustChangePassword?: boolean;
}

export interface School {
  _id: string;
  name: string;
  slug: string;
  plan_slug?: string;
  subscription_status?: SubscriptionStatus;
}

export interface AuthData {
  token: string;
  user: User;
  school: School;
  entitlements?: TenantEntitlements | null;
}

export interface AuthResponse {
  success: boolean;
  data?: AuthData;
  error?: string;
}
