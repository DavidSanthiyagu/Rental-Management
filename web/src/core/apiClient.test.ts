import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deactivateStaffAccount,
  getApiToken,
  listStaffAccounts,
  loginWithPin,
  resetAdminOwnerCredentials,
  resetOwnerPin,
  setApiToken,
  upsertStaffAccount,
} from './apiClient';

describe('apiClient', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.unstubAllGlobals();
  });

  it('stores, reads, and clears the API bearer token', () => {
    expect(getApiToken()).toBeNull();
    setApiToken('tok_abc');
    expect(getApiToken()).toBe('tok_abc');
    setApiToken(null);
    expect(getApiToken()).toBeNull();
  });

  it('loginWithPin returns user including branchId and throws on non-OK response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        token: 'jwt_123',
        user: {
          id: 'usr_staff_2',
          businessId: 'biz_1',
          branchId: 'br_north',
          role: 'staff',
          name: 'Ravi',
          preferredLang: 'ta',
        },
      }),
    }) as unknown as typeof fetch;

    const res = await loginWithPin('https://api.example.com', ' 9876543210 ', ' 1234 ');
    expect(res.token).toBe('jwt_123');
    expect(res.user.branchId).toBe('br_north');
    expect(globalThis.fetch).toHaveBeenCalledWith('https://api.example.com/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9876543210', pin: '1234' }),
    });

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
    }) as unknown as typeof fetch;

    await expect(loginWithPin('https://api.example.com', '9876543210', '0000')).rejects.toThrow(
      'API_ERROR_401'
    );
  });

  it('sends authenticated requests for list, upsert, and deactivate staff', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          staff: [
            {
              userId: 'usr_9',
              name: 'Karthik',
              phone: '9999988888',
              role: 'staff',
              branchId: 'br_main_001',
              canGiveRent: true,
              canReturn: true,
              canCorrectOrder: false,
              maxCorrectionAmount: 100,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          staff: {
            userId: 'usr_9',
            name: 'Karthik',
            phone: '9999988888',
            role: 'staff',
            branchId: 'br_main_001',
            canGiveRent: true,
            canReturn: true,
            canCorrectOrder: false,
            maxCorrectionAmount: 100,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ ok: true }),
      });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const list = await listStaffAccounts('https://api.example.com', 'tok_owner');
    expect(list).toHaveLength(1);
    expect(list[0].phone).toBe('9999988888');
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://api.example.com/owner/staff', {
      headers: { Authorization: 'Bearer tok_owner' },
    });

    const saved = await upsertStaffAccount('https://api.example.com', 'tok_owner', {
      name: 'Karthik',
      phone: '9999988888',
      pin: '4321',
      role: 'staff',
      branchId: 'br_main_001',
      branchName: 'Main Branch',
      preferredLang: 'ta',
      canGiveRent: true,
      canReturn: true,
      canCorrectOrder: false,
      maxCorrectionAmount: 100,
    });
    expect(saved.userId).toBe('usr_9');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.com/owner/staff');
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');

    await deactivateStaffAccount('https://api.example.com', 'tok_owner', 'usr/9');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      'https://api.example.com/owner/staff/usr%2F9',
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer tok_owner' },
      }
    );
  });

  it('resetOwnerPin handles success and server error codes', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true }),
    }) as unknown as typeof fetch;

    const okRes = await resetOwnerPin('https://api.example.com', ' 1234 ', ' 5678 ');
    expect(okRes.ok).toBe(true);
    expect(globalThis.fetch).toHaveBeenCalledWith('https://api.example.com/auth/reset-owner-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '1234', newPin: '5678' }),
    });

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: 'OWNER_ONLY_RESET' }),
    }) as unknown as typeof fetch;

    await expect(resetOwnerPin('https://api.example.com', 'ravi', '5678')).rejects.toThrow(
      'OWNER_ONLY_RESET'
    );
  });

  it('resetAdminOwnerCredentials posts updates and surfaces USERNAME_TAKEN', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ok: true,
        businessId: 'biz_1',
        ownerId: 'usr_owner_1',
        ownerPhone: 'newowner',
      }),
    }) as unknown as typeof fetch;

    const res = await resetAdminOwnerCredentials('https://api.example.com', 'tok_admin', 'biz_1', {
      ownerPhone: 'newowner',
      ownerPin: '9999',
    });
    expect(res.ownerPhone).toBe('newowner');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://api.example.com/admin/businesses/biz_1/owner-credentials',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer tok_admin',
        },
        body: JSON.stringify({ ownerPhone: 'newowner', ownerPin: '9999' }),
      }
    );

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ error: 'USERNAME_TAKEN' }),
    }) as unknown as typeof fetch;

    await expect(
      resetAdminOwnerCredentials('https://api.example.com', 'tok_admin', 'biz_1', {
        ownerPhone: 'taken',
      })
    ).rejects.toThrow('USERNAME_TAKEN');
  });
});
