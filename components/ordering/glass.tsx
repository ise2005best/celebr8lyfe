import { useId } from "react";
import type { DrinkOption } from "@/lib/types";
import { colorAt, drinkFill, glassFor, type GlassKind } from "./glassware";

// The Create Your Drink glass (chosen over a 3D version on 10 Dec).
// A glass per base, colour bands that blend, a liquid surface, ice, bubbles and highlights.

type Shape2D = {
  /** Inside of the glass, used to clip the drink. */
  inside: string;
  /** Glass outline (body, stem, foot). */
  outline: string;
  top: number;
  bottom: number;
  /** Inside half-width at a height, to size the liquid surface. */
  halfWidth: (y: number) => number;
  rimY: number;
  rimHalf: number;
  ice: boolean;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const SHAPES: Record<GlassKind, Shape2D> = {
  highball: {
    inside: "M54 34 L146 34 L140 250 Q139 260 129 260 L71 260 Q61 260 60 250 Z",
    outline: "M50 30 L150 30 L143 254 Q142 268 128 268 L72 268 Q58 268 57 254 Z",
    top: 44,
    bottom: 260,
    halfWidth: (y) => lerp(46, 39, (y - 34) / 226),
    rimY: 30,
    rimHalf: 50,
    ice: true,
  },
  rocks: {
    inside: "M40 124 L160 124 L153 250 Q152 258 140 258 L60 258 Q48 258 47 250 Z",
    outline: "M36 120 L164 120 L157 254 Q156 268 140 268 L60 268 Q44 268 43 254 Z",
    top: 134,
    bottom: 258,
    halfWidth: (y) => lerp(60, 53, (y - 124) / 134),
    rimY: 120,
    rimHalf: 64,
    ice: true,
  },
  coupe: {
    inside: "M30 112 L170 112 Q160 176 100 180 Q40 176 30 112 Z",
    outline: "M26 108 L174 108 Q164 182 104 186 L104 258 Q130 262 136 268 L64 268 Q70 262 96 258 L96 186 Q36 182 26 108 Z",
    top: 118,
    bottom: 180,
    halfWidth: (y) => 70 * Math.sqrt(Math.max(0, 1 - ((y - 112) / 70) ** 2)),
    rimY: 108,
    rimHalf: 74,
    ice: false,
  },
};

export function Glass({ chosen, className }: { chosen: DrinkOption[]; className?: string }) {
  const id = useId().replace(/:/g, "");
  const base = chosen.find((o) => o.type === "base");
  const kind = glassFor(base);
  const g = SHAPES[kind];
  const fill = drinkFill(chosen);
  const surfaceY = g.bottom - fill.level * (g.bottom - g.top);
  const topColor = colorAt(fill.layers, Math.max(0, fill.level - 0.001));
  const stops: { at: number; color: string }[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.max(fill.level, 0.001);
    stops.push({ at: t / Math.max(fill.level, 0.001), color: colorAt(fill.layers, t) });
  }
  const half = g.halfWidth(surfaceY);
  const ease = "500ms cubic-bezier(.2,.9,.3,1)";

  return (
    <svg viewBox="0 0 200 290" className={className} role="img" aria-label={base ? `Your drink: ${chosen.map((c) => c.name).join(", ")}` : "Empty glass"}>
      <defs>
        <clipPath id={`in-${id}`}>
          <path d={g.inside} />
        </clipPath>
        <linearGradient id={`drink-${id}`} x1="0" y1="1" x2="0" y2="0">
          {stops.map((s, i) => (
            <stop key={i} offset={s.at} stopColor={s.color} />
          ))}
        </linearGradient>
        {/* Curved-glass shading: darker at the edges, lighter through the middle. */}
        <linearGradient id={`body-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.35" />
          <stop offset="0.22" stopColor="#000" stopOpacity="0" />
          <stop offset="0.78" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id={`shine-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`shadow-${id}`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="100" cy="270" rx="70" ry="9" fill={`url(#shadow-${id})`} />

      <g clipPath={`url(#in-${id})`}>
        <rect x="0" y="0" width="200" height="290" fill="#fff" opacity="0.035" />
        {fill.level > 0 && (
          <>
            <rect x="0" width="200" y={surfaceY} height={g.bottom - surfaceY + 2} fill={`url(#drink-${id})`} opacity="0.92" style={{ transition: `y ${ease}, height ${ease}` }} />
            <rect x="0" width="200" y={surfaceY} height={g.bottom - surfaceY + 2} fill={`url(#body-${id})`} />
            {fill.ice && g.ice && (
              <>
                <rect x="70" y={surfaceY - 6} width="30" height="30" rx="5" fill="#f4fbff" opacity="0.28" stroke="#fff" strokeOpacity="0.4" transform={`rotate(-12 85 ${surfaceY + 9})`} />
                <rect x="102" y={surfaceY + 14} width="27" height="27" rx="5" fill="#f4fbff" opacity="0.22" stroke="#fff" strokeOpacity="0.35" transform={`rotate(14 115 ${surfaceY + 27})`} />
              </>
            )}
            {fill.soda &&
              [64, 82, 97, 112, 126, 138, 74, 120].map((cx, i) => (
                <circle key={i} cx={cx} r={1.6 + (i % 3) * 0.6} fill="#fff" opacity="0.5">
                  <animate attributeName="cy" from={g.bottom - 4} to={surfaceY + 4} dur={`${2.2 + (i % 4) * 0.5}s`} begin={`${i * 0.35}s`} repeatCount="indefinite" />
                </circle>
              ))}
            {fill.shimmer &&
              [70, 90, 110, 125, 85, 135, 100, 78].map((cx, i) => (
                <circle key={i} cx={cx} cy={surfaceY + 10 + ((i * 47) % Math.max(10, g.bottom - surfaceY - 14))} r="1.3" fill="#e9cf7a">
                  <animate attributeName="opacity" values="0.2;1;0.2" dur={`${1.4 + (i % 3) * 0.4}s`} repeatCount="indefinite" />
                </circle>
              ))}
          </>
        )}
      </g>

      {/* Liquid surface */}
      {fill.level > 0 && (
        <ellipse cx="100" cy={surfaceY} rx={half} ry={Math.max(2.5, half * 0.12)} fill={topColor} stroke="#fff" strokeOpacity="0.35" strokeWidth="1" style={{ transition: `cy ${ease}, rx ${ease}` }} />
      )}

      {/* Glass: outline, rim, and two highlights */}
      <path d={g.outline} fill="#fff" fillOpacity="0.04" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="100" cy={g.rimY} rx={g.rimHalf} ry={g.rimHalf * 0.1} fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.8" />
      <path d={kind === "coupe" ? "M44 120 Q52 150 72 166" : `M${100 - g.rimHalf + 12} ${g.rimY + 16} L${100 - g.rimHalf + 18} ${g.bottom - 18}`} stroke={`url(#shine-${id})`} strokeOpacity="0.9" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d={kind === "coupe" ? "M152 120 Q148 136 140 146" : `M${100 + g.rimHalf - 14} ${g.rimY + 24} L${100 + g.rimHalf - 18} ${g.rimY + 70}`} stroke="#fff" strokeOpacity="0.25" strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {fill.chilli && <ellipse cx="100" cy={g.rimY} rx={g.rimHalf} ry={g.rimHalf * 0.1} fill="none" stroke="#c62828" strokeWidth="5" />}
      {fill.mint && (
        <g transform={`translate(${100 + g.rimHalf - 14} ${g.rimY - 6}) rotate(25)`}>
          <path d="M0 0 C 10 -14, 26 -8, 22 8 C 12 10, 2 8, 0 0 Z" fill="#3f9b48" />
          <path d="M0 0 L 18 4" stroke="#2e7d32" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
}
