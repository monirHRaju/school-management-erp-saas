'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';

export interface GuardianChildItem {
  _id: string;
  studentId?: string;
  name: string;
  nameBn?: string;
  class: string;
  section?: string;
  shift?: string;
  group?: string;
  session?: string;
  rollNo?: string;
  photoUrl?: string;
  status?: string;
}

interface GuardianChildContextValue {
  childrenList: GuardianChildItem[];
  selectedChildId: string;
  selectedChild: GuardianChildItem | null;
  setSelectedChildId: (id: string) => void;
  loadingChildren: boolean;
  refreshChildren: () => Promise<void>;
}

const STORAGE_KEY = 'guardian_active_child';

const GuardianChildContext = createContext<GuardianChildContextValue | null>(null);

export function GuardianChildProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  const [childrenList, setChildrenList] = useState<GuardianChildItem[]>([]);
  const [selectedChildId, setSelectedChildIdState] = useState('');
  const [loadingChildren, setLoadingChildren] = useState(true);

  const loadChildren = useCallback(async () => {
    const token = getToken();
    if (!token || !isAuthenticated || user?.role !== 'guardian') {
      setLoadingChildren(false);
      return;
    }
    try {
      const res = await apiRequest<{ success: boolean; data: GuardianChildItem[] }>(
        '/api/guardian/children',
        { token }
      );
      if (res.success && Array.isArray(res.data)) {
        setChildrenList(res.data);
        if (res.data.length > 0) {
          let stored = '';
          try {
            stored = sessionStorage.getItem(STORAGE_KEY) || '';
          } catch {
            stored = '';
          }
          const valid = stored && res.data.some((c) => c._id === stored);
          setSelectedChildIdState(valid ? stored : res.data[0]._id);
        } else {
          setSelectedChildIdState('');
        }
      }
    } catch {
      // ignore
    } finally {
      setLoadingChildren(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    loadChildren();
  }, [loadChildren]);

  const setSelectedChildId = useCallback((id: string) => {
    setSelectedChildIdState(id);
    try {
      if (id) sessionStorage.setItem(STORAGE_KEY, id);
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const selectedChild = childrenList.find((c) => c._id === selectedChildId) || null;

  return (
    <GuardianChildContext.Provider
      value={{
        childrenList,
        selectedChildId,
        selectedChild,
        setSelectedChildId,
        loadingChildren,
        refreshChildren: loadChildren,
      }}
    >
      {children}
    </GuardianChildContext.Provider>
  );
}

export function useGuardianChild(): GuardianChildContextValue {
  const ctx = useContext(GuardianChildContext);
  if (!ctx) throw new Error('useGuardianChild must be used within GuardianChildProvider');
  return ctx;
}
