// The invoice's closing scene (prints and saves with the image too): a
// starry teal night fading from the red above, a "Merry Christmas" badge
// (Santa's hat over a ribbon, his beard below), a row of snowy houses, and
// Santa driving a red pickup with a Christmas tree. Drawn here in SVG (no
// outside pictures). Palette: teal #0e4452, red #a22532 / #e3262f, gold
// #f2b632, ice blue #9fdff0.

// Stars at fixed spots (the same on every invoice).
// Spread evenly with golden-ratio steps, so they never line up in streaks.
const STARS = Array.from({ length: 80 }, (_, i) => ({
  x: ((i * 0.618034 + 0.11) % 1) * 700,
  y: 24 + ((i * 0.754878 + 0.37) % 1) * 200,
  r: i % 7 === 0 ? 1.8 : i % 3 === 0 ? 1.2 : 0.8,
}));

// One house: its left edge, width, wall height and colours.
const HOUSES = [
  { x: 0, w: 92, h: 62, wall: "#f2b48a", trim: "#e8956a" },
  { x: 88, w: 70, h: 50, wall: "#e8716e", trim: "#cf5652" },
  { x: 156, w: 112, h: 78, wall: "#ef7f78", trim: "#d4605a" },
  { x: 266, w: 84, h: 56, wall: "#f2b48a", trim: "#e8956a" },
  { x: 348, w: 96, h: 70, wall: "#f4c39e", trim: "#e8a375" },
  { x: 442, w: 72, h: 52, wall: "#e8716e", trim: "#cf5652" },
  { x: 512, w: 104, h: 74, wall: "#ef7f78", trim: "#d4605a" },
  { x: 614, w: 86, h: 58, wall: "#f2b48a", trim: "#e8956a" },
];
const GROUND = 262;

function House({ x, w, h, wall, trim }) {
  const top = GROUND - h;
  const cols = Math.max(2, Math.floor((w - 16) / 20));
  const gap = (w - 16) / cols;
  return (
    <g>
      {/* chimney, roof with snow, walls */}
      <rect x={x + w * 0.68} y={top - 22} width="10" height="18" fill={trim} />
      <rect x={x + w * 0.68 - 2} y={top - 25} width="14" height="5" rx="2" fill="#ffffff" />
      <path d={`M${x - 2} ${top + 2} L${x + w / 2} ${top - 18} L${x + w + 2} ${top + 2} Z`} fill="#dff4f8" />
      <path d={`M${x - 2} ${top + 2} L${x + w / 2} ${top - 18} L${x + w + 2} ${top + 2} L${x + w + 2} ${top + 6} L${x - 2} ${top + 6} Z`} fill="#ffffff" opacity="0.9" />
      <rect x={x} y={top + 4} width={w} height={h - 4} fill={wall} />
      <rect x={x} y={top + 4} width={w} height="4" fill={trim} />
      {/* windows, warm light */}
      {Array.from({ length: cols }, (_, i) => (
        <g key={i}>
          <rect x={x + 8 + i * gap + gap / 2 - 5} y={top + 14} width="10" height="13" rx="1.5" fill="#f8d66a" stroke={trim} strokeWidth="1.5" />
          {h > 55 && <rect x={x + 8 + i * gap + gap / 2 - 5} y={top + 34} width="10" height="13" rx="1.5" fill="#f8d66a" stroke={trim} strokeWidth="1.5" />}
        </g>
      ))}
      {/* door */}
      <rect x={x + w / 2 - 7} y={GROUND - 20} width="14" height="20" rx="2" fill="#8a3b33" />
    </g>
  );
}

// A small icy tree between the houses.
function IceTree({ x, h }) {
  return (
    <g>
      <path d={`M${x} ${GROUND - h} L${x + h * 0.28} ${GROUND - 4} L${x - h * 0.28} ${GROUND - 4} Z`} fill="#8fd8d8" />
      <path d={`M${x} ${GROUND - h} V${GROUND}`} stroke="#5aa9ad" strokeWidth="2" />
      <path d={`M${x} ${GROUND - h * 0.6} l${h * 0.16} ${h * 0.18} M${x} ${GROUND - h * 0.6} l${-h * 0.16} ${h * 0.18} M${x} ${GROUND - h * 0.35} l${h * 0.2} ${h * 0.2} M${x} ${GROUND - h * 0.35} l${-h * 0.2} ${h * 0.2}`} stroke="#5aa9ad" strokeWidth="1.5" />
    </g>
  );
}

// Santa at the wheel of a red pickup with a Christmas tree in the back,
// driving to the left. Its front bumper sits at (x, GROUND).
function SantaTruck({ x }) {
  const y = GROUND;
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="88" cy="10" rx="96" ry="7" fill="#0b3a46" opacity="0.18" />
      {/* the tree in the back, lying on the bed with its top up and back */}
      <g transform="translate(112 -40) rotate(62)">
        <rect x="-4" y="-2" width="8" height="12" fill="#7a4a24" />
        <path d="M0 -40 L34 0 L-34 0 Z" fill="#23784a" />
        <path d="M0 -66 L28 -28 L-28 -28 Z" fill="#2f8f4e" />
        <path d="M0 -90 L20 -54 L-20 -54 Z" fill="#3fae62" />
        <path d="M0 -88 V-4" stroke="#1d6a3f" strokeWidth="1.5" opacity="0.5" />
      </g>
      {/* cab and Santa */}
      <path d="M38 -46 L48 -74 H90 V-46 Z" fill="#c41d26" />
      <path d="M46 -48 L54 -68 H70 V-48 Z" fill="#cfeff6" />
      <circle cx="80" cy="-58" r="7" fill="#f6c9a5" />
      <path d="M73 -56 C73 -46 78 -43 81 -43 C85 -43 88 -48 88 -56 C84 -52 77 -52 73 -56 Z" fill="#ffffff" />
      <path d="M72 -60 C72 -70 80 -74 87 -72 C92 -70 94 -66 94 -62 Z" fill="#e3262f" />
      <rect x="71" y="-63" width="20" height="4" rx="2" fill="#ffffff" />
      <circle cx="95" cy="-61" r="3" fill="#ffffff" />
      <rect x="74" y="-48" width="16" height="6" fill="#e3262f" />
      {/* body: hood, cab, bed */}
      <path d="M0 -14 C0 -30 6 -46 24 -46 H96 V-44 H186 C192 -44 194 -40 194 -34 V-14 C194 -8 190 -6 184 -6 H8 C3 -6 0 -9 0 -14 Z" fill="#e3262f" />
      <path d="M96 -44 V-10 M100 -34 H186" stroke="#c41d26" strokeWidth="2.5" />
      <rect x="-3" y="-16" width="12" height="7" rx="2" fill="#d9d9d9" />
      <rect x="2" y="-36" width="8" height="6" rx="2" fill="#f8d66a" />
      <rect x="186" y="-34" width="7" height="8" rx="1.5" fill="#f2a03a" />
      {/* wheels */}
      {[42, 154].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="-6" r="15" fill="#1d1d24" />
          <circle cx={cx} cy="-6" r="8" fill="#d9d9d9" />
          <circle cx={cx} cy="-6" r="3" fill="#9a9aa3" />
        </g>
      ))}
    </g>
  );
}

// logo: the restaurant's logo, shown on Santa's beard under "CHRISTMAS"
// ({ src, alt }), or nothing (the demo never shows the real logo). It's an
// HTML <img> over the drawing, not an SVG <image>, so Save as Image
// (html2canvas) and printing both include it.
export default function ChristmasTown({ className = "", logo = null }) {
  return (
    <div className={`relative ${className}`}>
      <Scene />
      {logo && (
        <img
          src={logo.src}
          alt={logo.alt}
          className="absolute object-contain"
          style={{ left: `${(350 - 50) / 7}%`, top: `${136 / 3}%`, width: `${100 / 7}%`, height: `${75 / 3}%` }}
        />
      )}
    </div>
  );
}

function Scene() {
  return (
    <svg viewBox="0 0 700 300" className="block w-full h-auto" role="img" aria-label="Merry Christmas: Santa drives through a snowy town">
      <defs>
        <linearGradient id="xmasTownSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a22532" />
          <stop offset="0.16" stopColor="#3a3443" />
          <stop offset="0.3" stopColor="#0e4452" />
          <stop offset="1" stopColor="#0e4452" />
        </linearGradient>
      </defs>
      <rect width="700" height="300" fill="url(#xmasTownSky)" />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity={s.r > 1 ? 0.95 : 0.7} />
      ))}

      {/* the town */}
      {HOUSES.map((h) => (
        <House key={h.x} {...h} />
      ))}
      {[84, 152, 262, 346, 438, 510, 612].map((x, i) => (
        <IceTree key={x} x={x} h={22 + (i % 3) * 6} />
      ))}
      <rect x="0" y={GROUND} width="700" height={300 - GROUND} fill="#ffffff" />
      <rect x="0" y={GROUND} width="700" height="3" fill="#dff4f8" />
      {/* Merry Christmas badge: Santa's hat, a ribbon, the words, his beard */}
      <g transform="translate(350 0)">
        {/* Santa's beard, big enough to hold the restaurant's logo */}
        <path d="M-62 128 C-60 176 -30 214 0 220 C30 214 60 176 62 128 C36 138 -36 138 -62 128 Z" fill="#9fdff0" />
        <path d="M-60 128 C-58 170 -30 206 0 212 C30 206 58 170 60 128 C36 138 -36 138 -60 128 Z" fill="#ffffff" />
        <path d="M-50 54 C-46 26 -22 12 4 14 C28 16 44 30 46 52 Z" fill="#e3262f" />
        <path d="M-50 54 C-46 26 -22 12 -4 14 C-20 22 -30 36 -32 54 Z" fill="#c41d26" />
        <path d="M-6 16 C-30 10 -52 18 -62 34" stroke="#e3262f" strokeWidth="14" strokeLinecap="round" fill="none" />
        <circle cx="-66" cy="38" r="11" fill="#ffffff" />
        <rect x="-56" y="50" width="112" height="22" rx="8" fill="#ffffff" />
        <rect x="-56" y="66" width="112" height="6" rx="3" fill="#9fdff0" />
        <path d="M-92 80 L-70 80 L-70 104 L-92 104 L-84 92 Z" fill="#c41d26" />
        <path d="M92 80 L70 80 L70 104 L92 104 L84 92 Z" fill="#c41d26" />
        <path d="M-74 78 H74 V100 C40 96 -40 96 -74 100 Z" fill="#e3262f" />
        <text x="0" y="96" textAnchor="middle" fontFamily="'Titan One', 'Solway', sans-serif" fontSize="17" fill="#ffffff" letterSpacing="1">
          MERRY
        </text>
        <text x="0" y="133" textAnchor="middle" fontFamily="'Titan One', 'Solway', sans-serif" fontSize="38" fill="#9fdff0" letterSpacing="1">
          CHRISTMAS
        </text>
        <text x="0" y="130" textAnchor="middle" fontFamily="'Titan One', 'Solway', sans-serif" fontSize="38" fill="#ffffff" letterSpacing="1">
          CHRISTMAS
        </text>
      </g>
      <SantaTruck x={430} />
    </svg>
  );
}
