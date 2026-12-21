import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import useSettings from '../lib/useSettings';

// New-drop popup. Everything (on/off, which product, wording, delay) is set in
// admin → Settings → Sales Tools. Shows once per browser session.
export default function LaunchPopup() {
  const s = useSettings();
  const router = useRouter();
  const [product, setProduct] = useState(null);
  const [show, setShow] = useState(false);

  const blocked = /^\/(cart|checkout|order-success|receipt)/.test(router.pathname);

  useEffect(() => {
    if (!s?.launchPopupEnabled || !s.launchPopupProductId || blocked) return;
    try { if (sessionStorage.getItem('zelux_launch_seen')) return; } catch {}
    let alive = true, timer;
    fetch('/api/products-list').then(r => r.json()).then(list => {
      const p = Array.isArray(list) && list.find(x => x.id === s.launchPopupProductId);
      if (!alive || !p || p.inStock === false) return;
      setProduct(p);
      const delay = Math.min(30, Math.max(1, Number(s.launchPopupDelay) || 3)) * 1000;
      timer = setTimeout(() => setShow(true), delay);
    }).catch(() => {});
    return () => { alive = false; clearTimeout(timer); };
  }, [s, blocked]);

  const close = () => {
    try { sessionStorage.setItem('zelux_launch_seen', '1'); } catch {}
    setShow(false);
  };

  if (!show || !product || blocked) return null;
  const img = (product.images || [])[0];
  const href = `/products/${product.slug || product.id}`;
  const badge = s.launchPopupBadge || 'Top Luxury · New Drop';
  const title = s.launchPopupTitle || `The New ${product.name}`;
  const sub = s.launchPopupSubtitle || 'Just landed at ZELUX. Be among the first to own it.';
  const btn = s.launchPopupButton || 'Shop Now';

  return (
    <div className="zl-overlay" onClick={close} role="dialog" aria-modal="true" aria-label={title}>
      <style>{`
        .zl-overlay{position:fixed;inset:0;z-index:300;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.72);backdrop-filter:blur(5px);animation:zlFade .35s ease both}
        .zl-card{position:relative;width:100%;max-width:380px;border-radius:26px;padding:2px;background:linear-gradient(120deg,#ff7a00,#ffb347,#ff5a00,#ffb347,#ff7a00);background-size:300% 300%;animation:zlPop .55s cubic-bezier(.2,1.2,.3,1) both,zlBorder 4s linear infinite;box-shadow:0 0 60px rgba(255,122,0,.35),0 24px 64px rgba(0,0,0,.6)}
        .zl-inner{border-radius:24px;overflow:hidden;background:linear-gradient(160deg,#1a0f05,#0b0704);text-align:center;padding:26px 22px 24px}
        .zl-badge{display:inline-block;font-size:10px;letter-spacing:.22em;text-transform:uppercase;font-weight:700;color:#1a0f05;background:linear-gradient(90deg,#ff9a1f,#ffc46b);padding:6px 14px;border-radius:999px;animation:zlPulse 1.8s ease-in-out infinite}
        .zl-imgwrap{position:relative;margin:18px auto 14px;width:210px;height:210px;display:flex;align-items:center;justify-content:center}
        .zl-imgwrap:before{content:"";position:absolute;inset:-10px;border-radius:50%;background:radial-gradient(circle,rgba(255,122,0,.55),transparent 65%);animation:zlGlow 2.4s ease-in-out infinite}
        .zl-img{position:relative;max-width:100%;max-height:100%;object-fit:contain;border-radius:18px;animation:zlFloat 3.2s ease-in-out infinite;filter:drop-shadow(0 14px 24px rgba(0,0,0,.55))}
        .zl-title{font-size:22px;line-height:1.15;font-weight:800;color:#fff;margin:4px 0 8px}
        .zl-sub{font-size:13px;color:#d9c3a8;margin-bottom:18px}
        .zl-btn{position:relative;overflow:hidden;display:block;width:100%;padding:14px;border-radius:14px;font-weight:800;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#1a0f05;background:linear-gradient(90deg,#ff7a00,#ffb347);box-shadow:0 8px 24px rgba(255,122,0,.45);transition:transform .2s}
        .zl-btn:hover{transform:scale(1.03)}
        .zl-btn:after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-20deg);animation:zlShine 2.6s ease-in-out infinite}
        .zl-close{position:absolute;top:12px;right:12px;z-index:2;width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;font-size:18px;line-height:30px;border:0;cursor:pointer}
        .zl-skip{margin-top:12px;font-size:11px;color:#a58f76;background:none;border:0;cursor:pointer}
        @keyframes zlFade{from{opacity:0}to{opacity:1}}
        @keyframes zlPop{from{opacity:0;transform:translateY(40px) scale(.9)}to{opacity:1;transform:none}}
        @keyframes zlBorder{0%{background-position:0% 50%}100%{background-position:300% 50%}}
        @keyframes zlPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
        @keyframes zlGlow{0%,100%{opacity:.6;transform:scale(.94)}50%{opacity:1;transform:scale(1.06)}}
        @keyframes zlFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-9px)}}
        @keyframes zlShine{0%{left:-60%}55%,100%{left:130%}}
        @media (prefers-reduced-motion:reduce){.zl-card,.zl-badge,.zl-img,.zl-btn:after,.zl-imgwrap:before,.zl-overlay{animation:none}}
      `}</style>
      <div className="zl-card" onClick={e => e.stopPropagation()}>
        <button className="zl-close" onClick={close} aria-label="Close">&times;</button>
        <div className="zl-inner">
          <span className="zl-badge">{badge}</span>
          {img && <div className="zl-imgwrap"><img className="zl-img" src={img} alt={product.name} /></div>}
          <h2 className="zl-title">{title}</h2>
          <p className="zl-sub">{sub}</p>
          <Link href={href} className="zl-btn" onClick={close}>{btn}</Link>
          <button className="zl-skip" onClick={close}>Maybe later</button>
        </div>
      </div>
    </div>
  );
}
