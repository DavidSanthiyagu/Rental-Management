export const config = {
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '0.0.0.0',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://postgres:postgres@localhost:5432/rental_management',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-secret-change-in-production',
  entitlementPrivateKeyPem: process.env.ENTITLEMENT_PRIVATE_KEY_PEM || undefined,
  entitlementPublicKeyPem: process.env.ENTITLEMENT_PUBLIC_KEY_PEM || undefined,
};
