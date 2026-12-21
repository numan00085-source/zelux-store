// Admin-only payment health check. Reads the Stripe key the store is really
// using (admin-saved keys, else env vars), asks Stripe whether it works, and
// reports what is missing. Never returns any key material.
import Stripe from 'stripe';
import { getEffectiveStripeKeys } from '../../lib/redis';
import { isAdminRequest } from '../../lib/adminAuth';

const modeOf = k => (!k ? null : /^(sk|rk|pk)_live_/.test(k) ? 'live' : /^(sk|rk|pk)_test_/.test(k) ? 'test' : 'unknown');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!(await isAdminRequest(req))) return res.status(401).json({ error: 'Unauthorized' });

  const checks = [];
  const add = (id, label, status, detail) => checks.push({ id, label, status, detail });

  let keys;
  try { keys = await getEffectiveStripeKeys(); } catch (e) { keys = {}; }
  const secretMode = modeOf(keys.secretKey);
  const pubMode = modeOf(keys.publishableKey);

  add('source', 'Key source', 'info', keys.source === 'admin' ? 'Keys saved in admin panel' : 'Keys from Vercel environment variables');
  if (!keys.secretKey) {
    add('secret', 'Stripe secret key', 'fail', 'No secret key found. Customers cannot pay. Add it in Settings or STRIPE_SECRET_KEY.');
    return res.json({ ok: false, checks });
  }
  add('secret', 'Stripe secret key', 'ok', `Present (${secretMode} mode)`);
  add('mode', 'Live vs test mode', secretMode === 'live' ? 'ok' : 'warn',
    secretMode === 'live' ? 'LIVE mode: real cards are charged.' : 'TEST mode: no real money moves. Switch to live keys to sell for real.');
  if (keys.publishableKey && pubMode && secretMode && pubMode !== secretMode) {
    add('pair', 'Key pair', 'fail', `Publishable key is ${pubMode} but secret key is ${secretMode}. They must match.`);
  }

  let stripe;
  try {
    stripe = new Stripe(keys.secretKey);
    const bal = await stripe.balance.retrieve();
    add('api', 'Stripe API reachable / key valid', 'ok', 'Stripe accepted the key.');
    const avail = (bal.available || []).map(b => `${(b.amount / 100).toFixed(2)} ${b.currency.toUpperCase()}`).join(', ');
    if (avail) add('balance', 'Available balance', 'info', avail);
  } catch (e) {
    add('api', 'Stripe API reachable / key valid', 'fail', `Stripe rejected the key: ${e.message}. It may be revoked, expired or restricted.`);
    return res.json({ ok: false, checks });
  }

  try {
    const acct = await stripe.accounts.retrieve();
    add('charges', 'Can accept payments', acct.charges_enabled ? 'ok' : 'fail',
      acct.charges_enabled ? 'Charges are enabled.' : 'Stripe has NOT enabled charges on this account. Finish verification in the Stripe dashboard.');
    add('payouts', 'Payouts to your bank', acct.payouts_enabled ? 'ok' : 'warn',
      acct.payouts_enabled ? 'Payouts are enabled.' : 'Payouts are not enabled yet (bank details or verification missing).');
    if (acct.requirements?.currently_due?.length) {
      add('due', 'Stripe needs information', 'warn', `Outstanding: ${acct.requirements.currently_due.slice(0, 5).join(', ')}`);
    }
  } catch (e) {
    add('charges', 'Account status', 'info', 'Key is restricted, so account details cannot be read (this is fine).');
  }

  add('whsecret', 'Webhook signing secret', process.env.STRIPE_WEBHOOK_SECRET ? 'ok' : 'warn',
    process.env.STRIPE_WEBHOOK_SECRET ? 'STRIPE_WEBHOOK_SECRET is set; events are signature-verified.'
      : 'STRIPE_WEBHOOK_SECRET is not set. Orders still work (the store re-checks each payment with Stripe), but add it for full protection.');
  try {
    const eps = await stripe.webhookEndpoints.list({ limit: 30 });
    const ours = eps.data.filter(e => /\/api\/stripe-webhook/.test(e.url));
    if (!ours.length) add('endpoint', 'Webhook endpoint', 'fail', 'No Stripe webhook points to /api/stripe-webhook. Paid orders will NOT appear in admin. Add one in Stripe → Developers → Webhooks for checkout.session.completed.');
    else {
      const live = ours.find(e => e.status === 'enabled' && (e.enabled_events.includes('checkout.session.completed') || e.enabled_events.includes('*')));
      add('endpoint', 'Webhook endpoint', live ? 'ok' : 'fail',
        live ? `Active: ${live.url}` : 'A webhook exists but is disabled or missing the checkout.session.completed event.');
    }
  } catch {
    add('endpoint', 'Webhook endpoint', 'info', 'Key cannot list webhooks, so this cannot be checked from here.');
  }

  res.json({ ok: !checks.some(c => c.status === 'fail'), checks });
}
