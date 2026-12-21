import crypto from 'crypto';
import { getRedis } from './redis';

function safeEqual(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

// The admin panel and the store share one Redis. The admin creates a random
// "link key" there on first use, so no Vercel env var has to be copied around.
async function linkKey() {
  try { return await getRedis().get('zelux:link-key'); } catch { return null; }
}

// Server-to-server check for calls from the admin panel's API proxy.
// Accepts the Redis link key, or (optionally) ADMIN_SECRET / ADMIN_KEY env
// vars. Fails CLOSED when nothing matches.
export async function isAdminRequest(req) {
  const secrets = [await linkKey(), process.env.ADMIN_SECRET, process.env.ADMIN_KEY, process.env.NEXT_PUBLIC_ADMIN_KEY].filter(Boolean);
  if (!secrets.length) return false;
  const provided = [req.headers['x-admin-secret'], req.headers['x-admin-key']].filter(Boolean);
  return provided.some(p => secrets.some(s => safeEqual(p, s)));
}
