import { getOrderByTrackingNumber, checkRateLimit } from '../../lib/redis';

function clientIp(req) {
  const f = req.headers['x-forwarded-for'];
  if (f) return f.split(',')[0].trim();
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  {
    const rl = await checkRateLimit(clientIp(req), 'receipt-lookup', 20).catch(() => ({ allowed: true }));
    if (rl.blocked) return res.status(403).json({ error: 'Access denied.' });
    if (!rl.allowed) return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }
  const { tracking } = req.query;
  if (!tracking) return res.status(400).json({ error: 'Tracking number required.' });

  try {
    const order = await getOrderByTrackingNumber(tracking.trim().toUpperCase());
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    // Only return what's needed for the receipt - no sensitive data beyond what customer already knows
    res.json({
      trackingNumber: order.trackingNumber,
      productName: order.productName,
      itemsSummary: order.itemsSummary,
      total: order.total,
      status: order.status,
      address: order.address,
      customerEmail: order.customerEmail,
      createdAt: order.createdAt,
      isDigitalOrder: order.isDigitalOrder,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
