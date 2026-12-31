export type UserRole = 'platform_admin' | 'owner' | 'staff';

export interface Env {
  DATABASE_URL: string;
  JWT_SECRET: string;
  CORS_ORIGIN: string;
  ENVIRONMENT?: string;
}

export interface AuthSession {
  userId: string;
  businessId: string | null;
  branchId?: string;
  role: UserRole;
  exp: number;
}

export interface AppVariables {
  session: AuthSession;
}
