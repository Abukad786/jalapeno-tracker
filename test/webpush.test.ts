// Checks our Worker push crypto against an independent implementation (http_ece).
import { describe, expect, it } from 'vitest';
import { createECDH, createPublicKey, verify, randomBytes } from 'node:crypto';
// @ts-expect-error no types
import ece from 'http_ece';
import { bytesToB64u, encryptPayload, vapidAuth, b64uToBytes } from '../worker/src/webpush';

describe('web push crypto', () => {
  it('encrypts a payload the browser side can decrypt (RFC 8291)', async () => {
    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const auth = randomBytes(16);
    const sub = {
      endpoint: 'https://push.example/abc',
      keys: { p256dh: bytesToB64u(ua.getPublicKey()), auth: bytesToB64u(auth) },
    };
    const msg = JSON.stringify({ title: 'Water Plant A', url: '#/checkin?plant=A' });
    const body = await encryptPayload(sub, new TextEncoder().encode(msg));
    const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth });
    expect(plain.toString()).toBe(msg);
  });

  it('signs a valid ES256 VAPID JWT', async () => {
    const k = createECDH('prime256v1');
    k.generateKeys();
    const v = { publicKey: bytesToB64u(k.getPublicKey()), privateKey: bytesToB64u(k.getPrivateKey()), subject: 'https://example.app' };
    const h = await vapidAuth('https://fcm.googleapis.com/fcm/send/xyz', v, 1_800_000_000);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h)!;
    expect(m[4]).toBe(v.publicKey);
    const claims = JSON.parse(Buffer.from(b64uToBytes(m[2])).toString());
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    const pub = b64uToBytes(v.publicKey);
    const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: bytesToB64u(pub.slice(1, 33)), y: bytesToB64u(pub.slice(33)) }, format: 'jwk' });
    const ok = verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(b64uToBytes(m[3])));
    expect(ok).toBe(true);
  });
});
