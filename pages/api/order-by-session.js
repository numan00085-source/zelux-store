import { getOrderBySessionId, checkRateLimit } from '../../lib/redis';

function clientIp(req) {
  const f = req.headers['x-forwarded-for'];
  if (f) return f.split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  {
    const rl = await checkRateLimit(clientIp(req), 'order-session', 30).catch(() => ({ allowed: true }));
    if (rl.blocked) return res.status(403).json({ error: 'Access denied.' });
    if (!rl.allowed) return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  const { session_id } = req.query;
  if (!session_id) return res.status(400).json({ error: 'session_id is required.' });
  try {
    const order = await getOrderBySessionId(session_id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    res.json({
      trackingNumber: order.trackingNumber,
      customerEmail: order.customerEmail,
      countryCode: order.countryCode || '',
      total: order.total,
      createdAt: order.createdAt,
    });
  } catch (err) {
    console.error('order-by-session error', err);
    res.status(500).json({ error: err.message });
  }
}
