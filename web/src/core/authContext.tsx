import React, { createContext, useContext, useState } from 'react';
import {
  getApiBaseUrl,
  loginWithPin,
  setApiToken,
  type UserPermissionsSummary,
} from './apiClient';
import type { UserRole } from './types';

export interface LoggedInUser {
  id: string;
  businessId: string | null;
  businessName?: string;
  branchId?: string;
  role: UserRole;
  name: string;
  preferredLang: 'ta' | 'en';
  permissions?: UserPermissionsSummary;
}

const USER_STORAGE_KEY = 'rental_pwa_user';

/**
 * TEMPORARY dummy test logins for testing all 3 roles before going live.
 * Remove this block once real users are seeded and tested in production.
 */
export const DUMMY_TEST_USERS: Record<string, { pin: string; user: LoggedInUser }> = {
  '9000000001': {
    pin: '1234',
    user: {
      id: 'usr_admin_001',
      businessId: null,
      role: 'platform_admin',
      name: 'Platform Admin',
      preferredLang: 'en',
    },
  },
  '9000000002': {
    pin: '1234',
    user: {
      id: 'usr_owner_001',
      businessId: 'biz_demo_001',
      businessName: 'Sri Murugan Rentals (Demo)',
      branchId: 'br_main_001',
      role: 'owner',
      name: 'Shop Owner',
      preferredLang: 'ta',
    },
  },
  '9000000003': {
    pin: '1234',
    user: {
      id: 'usr_staff_001',
      businessId: 'biz_demo_001',
      businessName: 'Sri Murugan Rentals (Demo)',
      branchId: 'br_main_001',
      role: 'staff',
      name: 'Shop Staff',
      preferredLang: 'ta',
    },
  },
};

interface AuthContextValue {
  user: LoggedInUser | null;
  isAuthRequired: boolean;
  login: (phone: string, pin: string) => Promise<LoggedInUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredUser(): LoggedInUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LoggedInUser;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<LoggedInUser | null>(() => loadStoredUser());
  // Enforce real Phone + PIN login whenever a backend API URL is configured.
  const isAuthRequired = Boolean(getApiBaseUrl());

  const login = async (phone: string, pin: string): Promise<LoggedInUser> => {
    const cleanPhone = phone.trim();
    const cleanPin = pin.trim();
    const baseUrl = getApiBaseUrl();

    // Try real backend API first when configured
    if (baseUrl) {
      try {
        const res = await loginWithPin(baseUrl, cleanPhone, cleanPin);
        setApiToken(res.token);
        try {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
        } catch {
          // Ignore storage errors
        }
        setUser(res.user);
        return res.user;
      } catch (err) {
        // Fall through to temporary dummy test logins while testing
        if (!DUMMY_TEST_USERS[cleanPhone]) {
          throw err;
        }
      }
    }

    const dummy = DUMMY_TEST_USERS[cleanPhone];
    if (dummy && dummy.pin === cleanPin) {
      setApiToken(null);
      try {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(dummy.user));
      } catch {
        // Ignore storage errors
      }
      setUser(dummy.user);
      return dummy.user;
    }

    throw new Error('API_ERROR_401');
  };

  const logout = () => {
    setApiToken(null);
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthRequired, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
