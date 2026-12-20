import { useState, useEffect } from 'react';

// One shared, cached fetch of the public storefront settings so several
// components on a page do not each hit /api/settings.
let cache = null;
let inflight = null;

export default function useSettings() {
  const [settings, setSettings] = useState(cache);
  useEffect(() => {
    if (cache) { setSettings(cache); return; }
    if (!inflight) {
      inflight = fetch('/api/settings').then(r => r.json()).then(d => { cache = d; return d; }).catch(() => null);
    }
    let alive = true;
    inflight.then(d => { if (alive && d) setSettings(d); });
    return () => { alive = false; };
  }, []);
  return settings;
}
