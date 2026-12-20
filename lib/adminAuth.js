import crypto from 'crypto';

function safeEqual(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

// Server-to-server check for calls coming from the admin panel's API proxy.
// Accepts the shared ADMIN_SECRET or the existing ADMIN_KEY. Fails CLOSED: if
// neither env var is configured, no request is treated as admin.
export function isAdminRequest(req) {
  const secrets = [process.env.ADMIN_SECRET, process.env.ADMIN_KEY, process.env.NEXT_PUBLIC_ADMIN_KEY].filter(Boolean);
  if (!secrets.length) return false;
  const provided = [req.headers['x-admin-secret'], req.headers['x-admin-key']].filter(Boolean);
  return provided.some(p => secrets.some(s => safeEqual(p, s)));
}
