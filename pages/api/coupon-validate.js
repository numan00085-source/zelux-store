import { getAllProducts, checkRateLimit } from '../../lib/redis';
import { seedProducts } from '../../lib/products';
import { findCoupon, applyCoupon } from '../../lib/coupons';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const rl = await checkRateLimit(ip, 'coupon', 20);
  if (!rl.allowed || rl.blocked) return res.status(429).json({ valid: false, message: 'Too many tries. Please wait a moment.' });

  const { code, cart } = req.body || {};
  if (!Array.isArray(cart) || !cart.length) return res.json({ valid: false, message: 'Your cart is empty.' });
  const catalog = (await getAllProducts()) || seedProducts;
  const priced = cart.slice(0, 30).map(i => {
    const p = catalog.find(x => x.id === i.id);
    return p ? { id: p.id, price: Number(p.price), quantity: Math.min(20, Math.max(1, parseInt(i.quantity, 10) || 1)) } : null;
  }).filter(Boolean);
  const r = applyCoupon(await findCoupon(code), priced);
  if (!r.ok) return res.json({ valid: false, message: r.message });
  res.json({ valid: true, discount: r.discount, code: r.coupon.code });
}
