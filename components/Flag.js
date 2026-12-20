import { useId } from 'react';

// Custom-drawn flags (no emoji, so they look identical on every device).
// Soft gloss, inner edge and drop shadow give the glassy "premium" look.

function starPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.382;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

function UsArt() {
  const stars = [];
  for (let row = 0; row < 9; row++) {
    const cols = row % 2 === 0 ? 6 : 5;
    for (let c = 0; c < cols; c++) {
      const x = row % 2 === 0 ? 1.3 + c * 2.5 : 2.55 + c * 2.5;
      stars.push(<polygon key={`${row}-${c}`} points={starPoints(x + 0.2, 1.35 + row * 1.37, 0.62)} fill="#fff" />);
    }
  }
  return (
    <>
      <rect width="38" height="26" fill="#fff" />
      {[0, 1, 2, 3, 4, 5, 6].map(i => (
        <rect key={i} y={i * 4} width="38" height="2" fill="#B22234" />
      ))}
      <rect width="16" height="14" fill="#1F2F6B" />
      {stars}
    </>
  );
}

function UkArt() {
  return (
    <>
      <rect width="38" height="26" fill="#1F2F6B" />
      <path d="M0 0L38 26M38 0L0 26" stroke="#fff" strokeWidth="4.6" />
      <path d="M0 0L38 26M38 0L0 26" stroke="#C8102E" strokeWidth="1.8" />
      <path d="M19 0V26M0 13H38" stroke="#fff" strokeWidth="7.4" />
      <path d="M19 0V26M0 13H38" stroke="#C8102E" strokeWidth="4.4" />
    </>
  );
}

const ART = { US: UsArt, GB: UkArt };

export default function Flag({ code, width = 28, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const Art = ART[code];
  const height = Math.round((width * 26) / 38);
  if (!Art) return null;
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 38 26"
      className={`flex-shrink-0 ${className}`}
      style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.45))' }}
      role="img"
      aria-label={code === 'US' ? 'United States flag' : 'United Kingdom flag'}
    >
      <defs>
        <clipPath id={`c${uid}`}><rect width="38" height="26" rx="4" /></clipPath>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".38" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".06" />
          <stop offset="1" stopColor="#000" stopOpacity=".22" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#c${uid})`}>
        <Art />
        <rect width="38" height="26" fill={`url(#g${uid})`} />
      </g>
      <rect x=".4" y=".4" width="37.2" height="25.2" rx="3.6" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".8" />
    </svg>
  );
}
