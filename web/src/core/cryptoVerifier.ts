/**
 * Web Crypto API verifier for server-issued signed entitlement tokens.
 * Uses ECDSA P-256 (broadly supported across Android Chrome, iOS Safari, and Desktop).
 *
 * In demo/offline-bootstrap mode where a token is prefixed with `demo.`,
 * verification returns `true` so the prototype runs without a backend signing server.
 */
export async function verifyEntitlementToken(
  signedToken: string,
  publicKeyJwk?: JsonWebKey
): Promise<boolean> {
  if (!signedToken) return false;
  if (signedToken.startsWith('demo.')) return true;
  if (!publicKeyJwk || !globalThis.crypto?.subtle) return false;

  const parts = signedToken.split('.');
  if (parts.length !== 2) return false;

  const [payloadB64, signatureB64] = parts;
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    const encoder = new TextEncoder();
    const data = encoder.encode(payloadB64);
    const signature = base64UrlToBytes(signatureB64);

    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      signature,
      data
    );
  } catch {
    return false;
  }
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
