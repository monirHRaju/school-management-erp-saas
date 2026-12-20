'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api';
import { getToken, removeToken, setToken } from '@/lib/auth';
import type { AuthResponse, School, User } from '@/types/auth';
import type { SubscriptionPlanFeatures, TenantEntitlements } from '@/types/superAdmin';

interface AuthContextValue {
  user: User | null;
  school: School | null;
  entitlements: TenantEntitlements | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  isReadOnly: boolean;
  hasFeature: (feature: keyof SubscriptionPlanFeatures) => boolean;
  refreshEntitlements: () => Promise<void>;
  refreshUser: () => Promise<void>;
  login: (credentials: { email?: string; phone?: string; password: string; schoolId?: string }) => Promise<void>;
  register: (params: {
    schoolName: string;
    slug: string;
    contact?: string;
    phone?: string;
    subscription_plan?: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [entitlements, setEntitlements] = useState<TenantEntitlements | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchEntitlements = useCallback(async (authToken: string) => {
    try {
      const res = await apiRequest<{ success: boolean; data: TenantEntitlements }>(
        '/api/subscription/entitlements',
        { token: authToken }
      );
      if (res.success && res.data) {
        setEntitlements(res.data);
      }
    } catch {
      // Ignore silent failure on entitlements refresh
    }
  }, []);

  const refreshEntitlements = useCallback(async () => {
    const t = token || getToken();
    if (!t) return;
    await fetchEntitlements(t);
  }, [token, fetchEntitlements]);

  const loadUser = useCallback(async () => {
    const t = getToken();
    if (!t) {
      setTokenState(null);
      setUser(null);
      setSchool(null);
      setEntitlements(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{
        success: boolean;
        data: { user: User; school: School; entitlements?: TenantEntitlements | null };
      }>('/api/auth/me', { token: t });
      if (res.success && res.data) {
        setTokenState(t);
        setUser(res.data.user);
        setSchool(res.data.school);
        if (res.data.entitlements) {
          setEntitlements(res.data.entitlements);
        } else {
          fetchEntitlements(t);
        }
      } else {
        removeToken();
        setTokenState(null);
        setUser(null);
        setSchool(null);
        setEntitlements(null);
      }
    } catch {
      removeToken();
      setTokenState(null);
      setUser(null);
      setSchool(null);
      setEntitlements(null);
    } finally {
      setLoading(false);
    }
  }, [fetchEntitlements]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = useCallback(
    async (credentials: { email?: string; phone?: string; password: string; schoolId?: string }) => {
      const res = await apiRequest<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (!res.success || !res.data) throw new Error(res.error || 'Login failed');
      setToken(res.data.token);
      setTokenState(res.data.token);
      setUser(res.data.user);
      setSchool(res.data.school);
      fetchEntitlements(res.data.token);
      const role = res.data.user.role;
      if (role === 'guardian') {
        router.push('/guardian');
      } else {
        router.push('/dashboard');
      }
    },
    [router, fetchEntitlements]
  );

  const register = useCallback(
    async (params: {
      schoolName: string;
      slug: string;
      contact?: string;
      phone?: string;
      subscription_plan?: string;
      name: string;
      email: string;
      password: string;
    }) => {
      const res = await apiRequest<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      if (!res.success || !res.data) throw new Error(res.error || 'Registration failed');
      setToken(res.data.token);
      setTokenState(res.data.token);
      setUser(res.data.user);
      setSchool(res.data.school);
      fetchEntitlements(res.data.token);
      router.push('/dashboard');
    },
    [router, fetchEntitlements]
  );

  const logout = useCallback(() => {
    removeToken();
    setTokenState(null);
    setUser(null);
    setSchool(null);
    setEntitlements(null);
    router.push('/login');
  }, [router]);

  const hasFeature = useCallback(
    (feature: keyof SubscriptionPlanFeatures): boolean => {
      if (!entitlements) return true; // optimistic before hydration to prevent flicker
      return Boolean(entitlements.features?.[feature]);
    },
    [entitlements]
  );

  const value: AuthContextValue = {
    user,
    school,
    entitlements,
    token,
    loading,
    isAuthenticated: !!token && !!user,
    isReadOnly: Boolean(entitlements?.isReadOnly),
    hasFeature,
    refreshEntitlements,
    refreshUser: loadUser,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
