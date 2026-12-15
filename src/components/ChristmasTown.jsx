// The snowy town along the bottom of the invoice page's Christmas night
// (screen only, behind the invoice): a row of snowy houses with lit
// windows, small icy trees and a snowy street, scrolling slowly from left
// to right (the same stretch repeated so it never ends), and Santa driving
// a red pickup with a Christmas tree across from left to right, wheels
// turning. Drawn here in SVG (no outside pictures); no sky of its own, so
// the red night shows above the roofs. Sizes come from --town-h (CSS).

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

// Santa at the wheel of a red pickup with a Christmas tree in the back.
// Drawn facing left with its front bumper at (0, 0) on the ground; the
// page flips it to drive right.
// logo: the restaurant's logo on the truck's door, below Santa (or nothing).
// words: the greeting on the back ("Feliz Navidad" / "Merry Christmas").
function SantaTruck({ logo, words }) {
  return (
    <g>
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
      <path d="M96 -44 V-10" stroke="#c41d26" strokeWidth="2.5" />
      {/* The truck is drawn facing left and flipped on the page, so the
          words and the logo are flipped back here to read the right way.
          The words sit on a cream sign with room all around, clear of the
          logo, the tail light and the wheel. */}
      <g transform="translate(286 0) scale(-1 1)">
        <rect x="102" y="-43" width="82" height="22" rx="7" fill="#fff8ec" stroke="#f2b632" strokeWidth="1.5" />
        <text x="143" y="-27" textAnchor="middle" textLength="70" lengthAdjust="spacingAndGlyphs" fontFamily="'Dancing Script', 'Brush Script MT', cursive" fontWeight="700" fontSize="16" fill="#b3121f">
          {words}
        </text>
      </g>
      {logo && (
        // On the door, just below Santa.
        <image href={logo} x="50" y="-46" width="46" height="35" preserveAspectRatio="xMidYMid meet" transform="translate(146 0) scale(-1 1)" />
      )}
      <rect x="-3" y="-16" width="12" height="7" rx="2" fill="#d9d9d9" />
      <rect x="2" y="-36" width="8" height="6" rx="2" fill="#f8d66a" />
      <rect x="186" y="-34" width="7" height="8" rx="1.5" fill="#f2a03a" />
      {/* wheels */}
      {[42, 154].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="-6" r="15" fill="#1d1d24" />
          <g className="xmas-wheel">
            <circle cx={cx} cy="-6" r="8" fill="#d9d9d9" />
            <path d={`M${cx - 8} -6 H${cx + 8} M${cx} -14 V2`} stroke="#9a9aa3" strokeWidth="2" />
            <circle cx={cx} cy="-6" r="3" fill="#9a9aa3" />
          </g>
        </g>
      ))}
    </g>
  );
}

// One stretch of town (700 wide); the page repeats it side by side.
function TownTile() {
  return (
    <svg viewBox="0 150 700 150" className="xmas-town-tile">
      {HOUSES.map((h) => (
        <House key={h.x} {...h} />
      ))}
      {[84, 152, 262, 346, 438, 510, 612].map((x, i) => (
        <IceTree key={x} x={x} h={22 + (i % 3) * 6} />
      ))}
      <rect x="0" y={GROUND} width="700" height={300 - GROUND} fill="#ffffff" />
      <rect x="0" y={GROUND} width="700" height="3" fill="#dff4f8" />
    </svg>
  );
}

// logo: the restaurant's logo for the truck (a picture path), or nothing
// (the demo never shows the real logo).
// lang: "es" or "en", following the invoice's ES / EN switch.
const GREETING = { es: "Feliz Navidad", en: "Merry Christmas" };
export default function ChristmasTown({ className = "", logo = null, lang = "es" }) {
  return (
    <div className={className} aria-hidden="true">
      <div className="xmas-town-track">
        {[0, 1, 2, 3].map((i) => (
          <TownTile key={i} />
        ))}
      </div>
      <div className="xmas-truck">
        <svg viewBox="-10 -100 215 118" className="xmas-truck-art">
          <SantaTruck logo={logo} words={GREETING[lang] || GREETING.es} />
        </svg>
      </div>
    </div>
  );
}
