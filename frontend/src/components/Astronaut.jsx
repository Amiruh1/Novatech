// Astronauta del inicio de sesión.
// mood: 'idle' (mira lo que escribes) | 'shy' (se tapa el visor) | 'peek' (abre los ojos) | 'error'
// look: -1 … 1, hacia dónde miran los ojos mientras escribes.
const HANDS = {
  idle: [[78, 250], [142, 250]],   // escondidas bajo el traje
  error: [[78, 250], [142, 250]],
  shy: [[93, 104], [127, 104]],    // tapando los ojos
  peek: [[84, 140], [136, 140]],   // bajan para dejar ver
};

function Glove({ x, y, flip }) {
  return (
    <g className="astro-hand" style={{ transform: `translate(${x}px, ${y}px)` }}>
      <g transform={flip ? 'scale(-1 1)' : undefined}>
        <rect x="-11" y="12" width="22" height="12" rx="4" fill="#b08a3e" />
        <path d="M-15 4c0-11 6-18 15-18s15 7 15 18c0 6-4 10-15 10S-15 10-15 4Z" fill="url(#astro-suit)" stroke="#c4cbd9" strokeWidth="1.5" />
        <path d="M-6-12v8M0-14v9M6-12v8" stroke="#c4cbd9" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </g>
  );
}

export default function Astronaut({ mood = 'idle', look = 0 }) {
  const [l, r] = HANDS[mood] || HANDS.idle;
  const eyeX = Math.max(-1, Math.min(1, look)) * 7;
  const wide = mood === 'peek';
  return (
    <svg className={`astro astro-${mood}`} viewBox="0 0 220 230" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="astro-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#e9cf96" stopOpacity=".45" /><stop offset="1" stopColor="#e9cf96" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="astro-suit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#d9dfea" /></linearGradient>
        <linearGradient id="astro-visor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#24305a" /><stop offset="1" stopColor="#0b1122" /></linearGradient>
        <clipPath id="astro-clip"><rect x="0" y="0" width="220" height="230" /></clipPath>
      </defs>
      <g clipPath="url(#astro-clip)">
        <circle cx="110" cy="108" r="100" fill="url(#astro-glow)" />
        <g className="astro-body">
          {/* antena con estrella */}
          <line x1="110" y1="38" x2="110" y2="20" stroke="#c4cbd9" strokeWidth="3" strokeLinecap="round" />
          <path className="astro-star" d="M110 6c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9Z" fill="#e9cf96" />
          {/* traje */}
          <rect x="52" y="160" width="116" height="80" rx="34" fill="url(#astro-suit)" stroke="#c4cbd9" strokeWidth="1.5" />
          <rect x="90" y="178" width="40" height="22" rx="6" fill="#111a2e" />
          <circle cx="101" cy="189" r="3.5" fill="#e9cf96" /><circle cx="111" cy="189" r="3.5" fill="#7ad7ff" /><rect x="118" y="186" width="7" height="6" rx="2" fill="#ff7a6e" />
          <ellipse cx="110" cy="160" rx="46" ry="10" fill="#c9d0de" />
          {/* casco */}
          <rect x="38" y="88" width="14" height="30" rx="6" fill="#b08a3e" />
          <rect x="168" y="88" width="14" height="30" rx="6" fill="#b08a3e" />
          <circle cx="110" cy="100" r="64" fill="url(#astro-suit)" stroke="#c4cbd9" strokeWidth="2" />
          <rect x="64" y="66" width="92" height="70" rx="34" fill="url(#astro-visor)" />
          <path d="M78 80c6-7 16-10 26-10" stroke="#fff" strokeOpacity=".45" strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="140" cy="122" r="2" fill="#fff" opacity=".5" /><circle cx="76" cy="118" r="1.4" fill="#fff" opacity=".5" />
          {/* cara */}
          <g className="astro-face" style={{ transform: `translateX(${eyeX}px)` }}>
            <g className="astro-eyes">
              {mood === 'error' ? (
                <>
                  <path d="M86 98l10 6M86 104l10-6" stroke="#7ad7ff" strokeWidth="3" strokeLinecap="round" />
                  <path d="M124 98l10 6M124 104l10-6" stroke="#7ad7ff" strokeWidth="3" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <ellipse cx="92" cy="102" rx={wide ? 9 : 7} ry={wide ? 11 : 9} fill="#7ad7ff" />
                  <ellipse cx="128" cy="102" rx={wide ? 9 : 7} ry={wide ? 11 : 9} fill="#7ad7ff" />
                  <circle cx="95" cy="98" r="2.4" fill="#fff" /><circle cx="131" cy="98" r="2.4" fill="#fff" />
                </>
              )}
            </g>
            {wide
              ? <ellipse cx="110" cy="122" rx="5" ry="6" fill="none" stroke="#7ad7ff" strokeWidth="2.5" />
              : <path d={mood === 'error' ? 'M100 125q10-7 20 0' : 'M100 119q10 8 20 0'} fill="none" stroke="#7ad7ff" strokeWidth="2.5" strokeLinecap="round" />}
          </g>
          <Glove x={l[0]} y={l[1]} />
          <Glove x={r[0]} y={r[1]} flip />
        </g>
      </g>
    </svg>
  );
}
