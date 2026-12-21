import { getRedis } from './redis';

const KEY = 'zelux:coupons';

export async function getCoupons() {
  try {
    const raw = await getRedis().get(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function normalizeCode(c) {
  return String(c || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
}

// cart items here must already be server-priced: [{ id, price, quantity }]
// Returns { ok, discount, coupon } or { ok:false, message }.
export function applyCoupon(coupon, cart) {
  if (!coupon || coupon.active === false) return { ok: false, message: 'This code is not valid.' };
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) return { ok: false, message: 'This code has expired.' };
  if (coupon.maxUses && (coupon.uses || 0) >= coupon.maxUses) return { ok: false, message: 'This code has already been used.' };
  const eligible = cart.filter(i => !coupon.productId || coupon.productId === 'all' || coupon.productId === i.id);
  const base = eligible.reduce((s, i) => s + i.price * i.quantity, 0);
  if (!(base > 0)) return { ok: false, message: 'This code does not apply to the items in your cart.' };
  const raw = coupon.type === 'percent' ? base * (Number(coupon.value) / 100) : Number(coupon.value);
  // never discount the eligible items below 50 cents
  const discount = Math.round(Math.max(0, Math.min(raw, base - 0.5)) * 100) / 100;
  if (!(discount > 0)) return { ok: false, message: 'This code does not apply to the items in your cart.' };
  return { ok: true, discount, coupon };
}

export async function findCoupon(code) {
  const c = normalizeCode(code);
  if (!c) return null;
  return (await getCoupons()).find(x => x.code === c) || null;
}

export async function markCouponUsed(code) {
  const redis = getRedis();
  const list = await getCoupons();
  const c = list.find(x => x.code === normalizeCode(code));
  if (!c) return;
  c.uses = (c.uses || 0) + 1;
  await redis.set(KEY, JSON.stringify(list));
}
