// Slug helpers. Products created from the admin panel have no slug in the
// payload, which made their storefront links `/products/undefined`.
export function slugify(text) {
  const s = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/g, '');
  return s || 'product';
}

export function uniqueSlug(name, products, selfId) {
  const base = slugify(name);
  const taken = new Set(products.filter(p => p.id !== selfId && p.slug).map(p => p.slug));
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

// Gives every product a slug. Returns true if anything changed.
export function backfillSlugs(products) {
  let changed = false;
  for (const p of products) {
    if (!p.slug) {
      p.slug = uniqueSlug(p.name, products, p.id);
      changed = true;
    }
  }
  return changed;
}
