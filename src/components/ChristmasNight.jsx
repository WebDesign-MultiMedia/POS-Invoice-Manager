// The invoice page's Christmas night (screen only): a deep red sky, a big
// moon, Santa's sleigh flying across from right to left (the reindeer lead),
// a snowy town scrolling by with Santa's red truck driving along the bottom, rows of dark red pine
// trees, falling snow and a snowy ground. Drawn here in SVG (no outside
// pictures). Absolute, never fixed (fixed layers made iPhone scrolling snap
// back), clipped so it never adds scrolling. It prints too, standing still
// (see the @media print rules for .xmas-* in index.css).
// Palette: night red #a22532 / #8a0c1d, tree reds #6f0a18 / #520711,
// teal #0e4452, gold #e7961e.

import ChristmasTown from "./ChristmasTown.jsx";

// Lots of snow down the whole page, so it never looks plain when you scroll:
// 48 big flakes at set spots and speeds (the same every time), over three
// layers of fine falling snow (.xmas-snow in index.css).
const FLAKE_SHAPES = ["❅", "❆", "❄"];
const FLAKES = Array.from({ length: 48 }, (_, i) => {
  const duration = 12 + ((i * 7) % 10);
  return {
    shape: FLAKE_SHAPES[i % 3],
    left: `${((i * 0.618034 + 0.05) % 1) * 100}%`,
    size: `${0.9 + ((i * 0.37) % 1) * 1.1}rem`,
    // Negative delays start each flake part-way down, so the page is full
    // of snow straight away instead of all of it starting at the top.
    animation: `xmas-fall ${duration}s linear ${-((i * 0.754878) % 1) * duration}s infinite, xmas-sway ${3 + (i % 3)}s ease-in-out ${-(i % 4)}s infinite`,
    opacity: 0.55 + ((i * 0.29) % 1) * 0.45,
    // Where it sits when printed (paper doesn't move): spread top to bottom.
    printTop: `${((i * 0.754878 + 0.13) % 1) * 96}%`,
  };
});

// logo: the restaurant's logo, painted on Santa's truck (null in the demo).
export default function ChristmasNight({ logo = null }) {
  return (
    <div className="xmas-sky" aria-hidden="true">
      <div className="xmas-moon">
        <span className="xmas-crater" style={{ left: "22%", top: "58%", width: "26%", height: "13%" }}></span>
        <span className="xmas-crater" style={{ left: "55%", top: "70%", width: "18%", height: "9%" }}></span>
        <span className="xmas-crater" style={{ left: "62%", top: "30%", width: "9%", height: "6%" }}></span>
        <span className="xmas-crater" style={{ left: "14%", top: "34%", width: "8%", height: "12%" }}></span>
      </div>
      <PineTrees />
      <div className="xmas-sleigh">
        <SantaSleigh />
      </div>
      <div className="xmas-snow"></div>
      <div className="xmas-snow xmas-snow-2"></div>
      <div className="xmas-snow xmas-snow-3"></div>
      {FLAKES.map((f, i) => (
        <span key={i} className="xmas-flake" style={{ left: f.left, fontSize: f.size, animation: f.animation, opacity: f.opacity, "--print-top": f.printTop }}>
          {f.shape}
        </span>
      ))}
      <ChristmasTown className="xmas-town" logo={logo} />
    </div>
  );
}

// One pine: three stacked tiers and a trunk, its base at (x, base).
function pine(x, base, h) {
  const w = h * 0.55;
  const t = h / 3;
  const tier = (top, bottom, half) => `M${x} ${top} L${x + half} ${bottom} L${x - half} ${bottom} Z`;
  return [
    tier(base - h, base - h + t * 1.4, w * 0.32),
    tier(base - h + t * 0.7, base - h + t * 2.2, w * 0.42),
    tier(base - h + t * 1.5, base - t * 0.25, w * 0.5),
    `M${x - h * 0.05} ${base - t * 0.3} h${h * 0.1} v${t * 0.3} h${-h * 0.1} Z`,
  ].join(" ");
}

// Two rows of trees on rolling hills, like the forest under the moon.
const BACK_TREES = [40, 150, 260, 380, 470, 590, 700, 820, 930, 1040, 1150].map((x, i) => pine(x, 300, 150 + ((i * 37) % 60)));
const FRONT_TREES = [0, 95, 205, 320, 430, 545, 655, 770, 880, 990, 1100, 1200].map((x, i) => pine(x, 330, 120 + ((i * 53) % 70)));
function PineTrees() {
  return (
    <svg className="xmas-trees" viewBox="0 0 1200 340" preserveAspectRatio="xMidYMax slice">
      <path d="M0 210 C200 150 380 190 600 170 C820 150 1000 190 1200 160 V340 H0 Z" fill="#7d0d1c" />
      {BACK_TREES.map((d, i) => (
        <path key={`b${i}`} d={d} fill="#6f0a18" />
      ))}
      <path d="M0 270 C250 230 420 265 640 245 C860 225 1020 262 1200 240 V340 H0 Z" fill="#5f0915" />
      {FRONT_TREES.map((d, i) => (
        <path key={`f${i}`} d={d} fill="#520711" />
      ))}
    </svg>
  );
}

// One reindeer, facing left, galloping. lead: the red-nosed one in front.
function Reindeer({ x, y, lead = false }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {/* back legs */}
      <path d="M92 58 L120 70 L132 66" stroke="#b5642a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M86 62 L106 84 L118 84" stroke="#a65a24" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* body, neck, tail */}
      <ellipse cx="68" cy="50" rx="38" ry="17" fill="#cf7d36" />
      <ellipse cx="62" cy="56" rx="24" ry="8" fill="#f4d6a8" />
      <path d="M34 48 L22 20 L38 16 L48 44 Z" fill="#cf7d36" />
      <ellipse cx="106" cy="42" rx="7" ry="5" fill="#f4d6a8" />
      {/* front legs */}
      <path d="M44 58 L22 70 L10 66" stroke="#b5642a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M50 62 L36 84 L24 86" stroke="#a65a24" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* head */}
      <ellipse cx="22" cy="16" rx="14" ry="10" fill="#cf7d36" />
      <ellipse cx="9" cy="20" rx="9" ry="6" fill="#e3a067" />
      <circle cx="2" cy="18" r={lead ? 5 : 3.5} fill={lead ? "#e8243c" : "#5a2a12"} />
      <path d="M18 12 q3 3 6 0" stroke="#3b1d0c" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <ellipse cx="33" cy="9" rx="7" ry="3.5" fill="#b5642a" transform="rotate(-30 33 9)" />
      {/* antlers */}
      <path d="M26 6 C24 -6 30 -14 36 -20 M29 -6 L22 -12 M32 -12 L40 -14 M20 6 C16 -4 18 -12 22 -18 M18 -4 L11 -8" stroke="#f0a83a" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      {/* harness band with white dots, and a bell at the collar */}
      <rect x="80" y="32" width="9" height="36" rx="4" fill="#0e4452" transform="rotate(-8 84 50)" />
      <circle cx="84" cy="40" r="1.8" fill="#fff" />
      <circle cx="84" cy="50" r="1.8" fill="#fff" />
      <circle cx="84" cy="60" r="1.8" fill="#fff" />
      <path d="M30 30 Q40 40 50 34" stroke="#0e4452" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="38" r="4.5" fill="#f2b632" />
      <path d="M36 40 q4 6 8 0" stroke="#e8243c" strokeWidth="2.5" fill="none" />
    </g>
  );
}

// Santa waving from his sleigh full of presents, pulled by two reindeer.
function SantaSleigh() {
  return (
    <svg viewBox="-10 -30 620 230" className="w-full h-full">
      <Reindeer x={0} y={40} lead />
      <Reindeer x={150} y={30} />
      {/* reins from Santa's hand to the harnesses */}
      <path d="M432 108 C360 80 300 110 234 78 C200 66 150 98 84 86" stroke="#0e4452" strokeWidth="2.5" fill="none" />

      {/* presents in the back of the sleigh */}
      <rect x="500" y="44" width="46" height="46" rx="4" fill="#0e7c86" />
      <rect x="519" y="44" width="8" height="46" fill="#f2b632" />
      <path d="M523 44 c-10 -14 -22 -6 -12 2 M523 44 c10 -14 22 -6 12 2" stroke="#f2b632" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="470" y="62" width="34" height="32" rx="3" fill="#2f8f4e" />
      <rect x="484" y="62" width="6" height="32" fill="#e8243c" />

      {/* Santa: waving arm, coat, face, beard, hat */}
      <path d="M440 92 C424 78 418 58 414 40" stroke="#c81e32" strokeWidth="15" strokeLinecap="round" fill="none" />
      <circle cx="413" cy="34" r="10" fill="#0e4452" />
      <path d="M418 48 h14" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="456" cy="102" rx="34" ry="36" fill="#d42335" />
      <circle cx="456" cy="52" r="20" fill="#f6c9a5" />
      <circle cx="438" cy="56" r="5" fill="#f6c9a5" />
      <path d="M436 58 C436 92 450 104 458 104 C470 104 478 92 478 58 C470 70 444 70 436 58 Z" fill="#ffffff" />
      <path d="M444 64 C450 58 456 62 457 64 C458 62 464 58 470 64 C464 70 458 66 457 66 C456 66 450 70 444 64 Z" fill="#f4f1ec" />
      <circle cx="457" cy="58" r="4.5" fill="#ee7d7d" />
      <path d="M446 49 q3 -3 6 0 M462 49 q3 -3 6 0" stroke="#3b1d0c" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="448" cy="56" rx="3.5" ry="2" fill="#f4a3a3" opacity="0.8" />
      <ellipse cx="468" cy="56" rx="3.5" ry="2" fill="#f4a3a3" opacity="0.8" />
      <path d="M436 42 C438 20 456 10 474 14 C490 18 500 30 504 46 L496 48 C492 36 484 30 476 30 L480 42 Z" fill="#d42335" />
      <rect x="433" y="36" width="50" height="11" rx="5.5" fill="#ffffff" />
      <circle cx="503" cy="49" r="7" fill="#ffffff" />

      {/* sleigh body with a curled front, gold trim, teal runners */}
      <path d="M392 104 H548 C566 104 572 118 568 136 C564 154 552 162 534 162 H414 C394 162 384 150 382 134 C380 120 384 104 392 104 Z" fill="#e7961e" />
      <path d="M396 112 H544 C556 112 560 122 557 134 C554 148 546 154 532 154 H416 C402 154 394 146 392 134 C390 122 392 112 396 112 Z" fill="#cf7a14" />
      <path d="M392 104 C368 102 360 120 368 132 C376 142 392 136 390 126 C388 118 378 120 380 126" stroke="#e7961e" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M420 120 H528 M420 136 H528" stroke="#f2b632" strokeWidth="2.5" opacity="0.7" />
      <path d="M430 162 V182 M520 162 V182" stroke="#0e4452" strokeWidth="5" strokeLinecap="round" />
      <path d="M372 182 H560 C578 182 584 168 576 160" stroke="#0e4452" strokeWidth="6" fill="none" strokeLinecap="round" />
    </svg>
  );
}
