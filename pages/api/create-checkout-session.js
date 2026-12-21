import Stripe from 'stripe';
import { getEffectiveStripeKeys, checkRateLimit, getRedis, getAllProducts } from '../../lib/redis';
import { seedProducts } from '../../lib/products';
import { findCoupon, applyCoupon } from '../../lib/coupons';
import { SHIPPING_COUNTRIES } from '../../components/CountrySelect';

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return forwarded.split(',')[0].trim();
  if (req.headers['x-real-ip']) return req.headers['x-real-ip'];
  return req.socket?.remoteAddress || 'unknown';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const ip = getClientIp(req);
  const rateCheck = await checkRateLimit(ip, 'checkout', 15);
  if (rateCheck.blocked) return res.status(403).json({ error: 'Access denied.' });
  if (!rateCheck.allowed) return res.status(429).json({ error: 'Too many checkout attempts. Please wait a moment and try again.' });

  let secretKey;
  try {
    const keys = await getEffectiveStripeKeys();
    secretKey = keys.secretKey;
  } catch (e) {
    secretKey = process.env.STRIPE_SECRET_KEY;
  }

  if (!secretKey) {
    return res.status(500).json({ error: 'Payment gateway is not configured.' });
  }

  const stripe = new Stripe(secretKey);
  const { cart: clientCart, form } = req.body || {};
  if (!Array.isArray(clientCart) || clientCart.length === 0 || clientCart.length > 30 || !form || typeof form !== 'object') {
    return res.status(400).json({ error: 'Your cart is empty or invalid.' });
  }
  if (typeof form.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email) || !form.name) {
    return res.status(400).json({ error: 'A valid name and email are required.' });
  }

  try {
    // SECURITY: the browser's cart is only trusted for WHICH product, variant
    // and quantity. Price, name, image, digital flag and download link are
    // always re-read from the server catalog, so a tampered request cannot
    // buy anything at a custom price or attach a different file link.
    const catalog = (await getAllProducts()) || seedProducts;
    const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const cart = clientCart.map(item => {
      const p = catalog.find(x => x.id === item.id);
      if (!p || p.inStock === false) {
        const e = new Error(`"${clip(item && item.name, 80) || 'An item'}" is no longer available. Please remove it from your cart.`);
        e.status = 400;
        throw e;
      }
      const qty = Math.min(20, Math.max(1, parseInt(item.quantity, 10) || 1));
      const cust = item.customization && typeof item.customization === 'object'
        ? { name: clip(item.customization.name, 20), number: clip(item.customization.number, 6) }
        : null;
      return {
        id: p.id,
        name: p.name,
        price: Number(p.price),
        images: (p.images || []).filter(u => /^https?:\/\//.test(u || '')),
        isDigital: !!p.isDigital,
        fileUrl: p.isDigital ? (p.fileUrl || '') : '',
        quantity: qty,
        selectedVariant: clip(item.selectedVariant, 60),
        customization: p.customizable ? cust : null,
      };
    });
    if (cart.some(i => !(i.price > 0))) {
      return res.status(400).json({ error: 'A product in your cart has no valid price.' });
    }
    const physical = cart.some(i => !i.isDigital);
    if (physical && !SHIPPING_COUNTRIES.some(c => c.code === form.country)) {
      return res.status(400).json({ error: 'Please select a supported shipping country.' });
    }

    const line_items = cart.map(item => {
      const parts = [item.selectedVariant];
      if (item.customization && (item.customization.name || item.customization.number)) {
        const custParts = [item.customization.name, item.customization.number].filter(Boolean).join(' #');
        if (custParts) parts.push(`Custom: ${custParts}`);
      }
      const label = parts.filter(Boolean).join(', ');
      return {
        price_data: {
          currency: 'usd',
          product_data: { name: `${item.name}${label ? ` (${label})` : ''}`, ...(item.images[0] ? { images: [item.images[0]] } : {}) },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.quantity,
      };
    });

    // Build a compact, human-readable summary of every item's options for the order record.
    // Stripe metadata values must be <= 500 characters each, so we keep this concise.
    const itemsSummary = cart.map(item => {
      const bits = [`${item.name} x${item.quantity}`];
      if (item.selectedVariant) bits.push(item.selectedVariant);
      if (item.customization && (item.customization.name || item.customization.number)) {
        const custParts = [item.customization.name, item.customization.number].filter(Boolean).join(' #');
        if (custParts) bits.push(`Custom: ${custParts}`);
      }
      return bits.join(' | ');
    }).join(' ;; ').slice(0, 490);

    // Digital Assets: any cart item with isDigital=true has no shipping
    // concept - the customer gets a download link instead. Collecting these
    // file URLs into the order record (rather than re-looking them up later
    // from a product ID that might since have changed/been deleted) means
    // the admin can always retrieve exactly what was sold at the time of
    // purchase. Joined with a delimiter unlikely to appear in a URL, and
    // truncated defensively to stay under Stripe's 500-char metadata limit -
    // same reasoning as itemsSummary above, just a tighter cap since this is
    // a secondary field, not the primary order summary.
    const digitalItems = cart.filter(item => item.isDigital && item.fileUrl);
    const isDigitalOrder = digitalItems.length > 0;
    const digitalFileLinks = digitalItems.map(item => `${item.name}: ${item.fileUrl}`).join(' ;; ').slice(0, 400);

    // Real fix: shipping was previously never actually charged through
    // Stripe at all - cart.js and checkout.js only ever displayed a
    // shipping figure as text, while the actual payment only ever included
    // product line items. Fixed here by adding a genuine Stripe
    // shipping_options entry, computed from settings read directly from
    // Redis server-side - NOT from any shipping/total value the client
    // sent in the request body, since trusting a client-computed charge
    // amount would let a tampered request pay $0 shipping regardless of
    // what the storefront UI displayed. An all-digital cart (every item
    // isDigital) gets a genuine $0/"No shipping required" rate rather than
    // simply omitting shipping_options, so the Stripe checkout page itself
    // is explicit about why there's nothing to pay for delivery, matching
    // what cart.js/checkout.js already show before the customer gets here.
    const redis = getRedis();
    const settingsRaw = await redis.get('zelux:settings');
    const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
    const freeShippingThreshold = settings.freeShippingThreshold ?? 30;
    const shippingFee = settings.shippingFee ?? 5.99;
    const isAllDigitalCart = cart.length > 0 && cart.every(item => item.isDigital);

    // total is computed server-side from the cart's own prices/quantities,
    // not trusted from the client-sent value - this was a related gap worth
    // closing at the same time: a tampered request claiming an inflated
    // total could otherwise fake crossing the free-shipping threshold and
    // get free shipping on an order that shouldn't qualify. The product
    // prices themselves were already safe (line_items are built from each
    // cart item's own price field below), so this only affects the
    // shipping-threshold decision, not the actual amount charged for items.
    const serverComputedTotal = cart.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);

    let shippingAmountCents;
    let shippingLabel;
    if (isAllDigitalCart) {
      shippingAmountCents = 0;
      shippingLabel = 'No shipping required (digital order)';
    } else if (serverComputedTotal >= freeShippingThreshold) {
      shippingAmountCents = 0;
      shippingLabel = 'Free shipping';
    } else {
      shippingAmountCents = Math.round(shippingFee * 100);
      shippingLabel = 'Standard shipping';
    }

    // Coupon: re-validated here from the server catalog; the browser's claimed discount is never used.
    let couponCode = '';
    let couponDiscount = 0;
    let discounts;
    if (form.coupon) {
      const r = applyCoupon(await findCoupon(form.coupon), cart);
      if (!r.ok) {
        const e = new Error(r.message);
        e.status = 400;
        throw e;
      }
      couponCode = r.coupon.code;
      couponDiscount = r.discount;
      const sc = await stripe.coupons.create({ amount_off: Math.round(r.discount * 100), currency: 'usd', duration: 'once', max_redemptions: 1, name: `Code ${couponCode}` });
      discounts = [{ coupon: sc.id }];
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      ...(discounts ? { discounts } : {}),
      line_items,
      mode: 'payment',
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: shippingAmountCents, currency: 'usd' },
            display_name: shippingLabel,
          },
        },
      ],
      success_url: `${req.headers.origin}/order-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${req.headers.origin}/cart`,
      // Deliberately NOT collecting shipping address via Stripe
      // (shipping_address_collection) - the customer already provides their
      // full address on our own /checkout form (see metadata.shippingAddress
      // below), and the webhook already only ever reads that, never
      // Stripe's own collected address. Having Stripe additionally ask for
      // an address was pure redundancy and a real source of confusion: a
      // customer could select a different country in Stripe's own form
      // (e.g. accidentally choosing France while actually ordering from
      // Bangladesh), and even though that mismatched data was never actually
      // used anywhere, it created confusion at checkout time. Removing this
      // means there is exactly one address the customer ever provides, and
      // exactly one address that ever reaches the admin panel.
      metadata: {
        customerName: clip(form.name, 100),
        customerEmail: clip(form.email, 150),
        customerPhone: clip(form.phone, 30),
        shippingAddress: isDigitalOrder && !form.address
          ? 'Not applicable - digital order, delivered via email'
          : `${clip(form.address, 200)}, ${clip(form.city, 80)}, ${clip(form.state, 40)} ${clip(form.zip, 15)}, ${SHIPPING_COUNTRIES.find(c => c.code === form.country)?.name || clip(form.country, 3)}`,
        countryCode: clip(form.country, 3),
        city: clip(form.city, 80),
        state: clip(form.state, 40),
        zip: clip(form.zip, 15),
        itemsSummary,
        couponCode,
        couponDiscount: String(couponDiscount),
        isDigitalOrder: isDigitalOrder ? 'true' : 'false',
        digitalFileLinks,
      },
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error('create-checkout-session error', err);
    res.status(err.status || 500).json({ error: err.message });
  }
}
