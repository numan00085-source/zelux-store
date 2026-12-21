import { useEffect } from 'react';
import useSettings from '../lib/useSettings';

// Thin top strip. Text and on/off are controlled from admin → Settings → Sales Tools.
export default function AnnouncementBar() {
  const s = useSettings();
  const show = !!s && s.announcementEnabled !== false;
  // lets pages push their content down by the strip's height (see globals.css)
  useEffect(() => {
    document.body.classList.toggle('has-announcement', show);
    return () => document.body.classList.remove('has-announcement');
  }, [show]);
  if (!show) return null;
  const free = s.freeShippingThreshold ?? 49;
  const text = (s.announcementText || '').trim() || `Free shipping on orders over $${free}  |  30-day easy returns  |  Secure checkout`;
  return (
    <div className="w-full bg-zelux-cyan text-zelux-navy text-center text-[11px] sm:text-xs font-semibold tracking-wide py-1.5 px-3 relative z-[60]">
      {text}
    </div>
  );
}
