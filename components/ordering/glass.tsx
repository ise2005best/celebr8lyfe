import type { DrinkOption } from "@/lib/types";

/**
 * The Create Your Drink glass. It fills as choices are made: the base first, then a layer per flavour,
 * then extras on top (soda adds bubbles, mint a leaf, chilli a rim, gold shimmer sparkles).
 */
export function Glass({ chosen, className }: { chosen: DrinkOption[]; className?: string }) {
  const base = chosen.find((o) => o.type === "base");
  const flavours = chosen.filter((o) => o.type === "flavour");
  const addOns = chosen.filter((o) => o.type === "add_on");
  const has = (name: string) => addOns.some((o) => o.name.toLowerCase().includes(name));

  const bottom = 262;
  const fullHeight = 196;
  const layers: { color: string; height: number; key: string }[] = [];
  if (base) {
    layers.push({ key: base.id, color: base.color, height: fullHeight * 0.48 });
    flavours.forEach((f) => layers.push({ key: f.id, color: f.color, height: (fullHeight * 0.36) / flavours.length }));
    if (addOns.length) layers.push({ key: "top", color: has("soda") ? "#f2f6f8" : layers[layers.length - 1].color, height: fullHeight * 0.1 });
  }
  let y = bottom;
  const rects = layers.map((l) => {
    y -= l.height;
    return { ...l, y };
  });
  const surface = y;

  return (
    <svg viewBox="0 0 200 290" className={className} role="img" aria-label={base ? `Your drink: ${chosen.map((c) => c.name).join(", ")}` : "Empty glass"}>
      <defs>
        <clipPath id="glass-inside">
          <path d="M42 34 L158 34 L147 250 Q146 262 134 262 L66 262 Q54 262 53 250 Z" />
        </clipPath>
        <linearGradient id="glass-shine" x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.25" stopColor="#fff" stopOpacity="0.02" />
          <stop offset="0.8" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
        </linearGradient>
      </defs>

      <g clipPath="url(#glass-inside)">
        <rect x="0" y="0" width="200" height="290" fill="#ffffff" opacity="0.03" />
        {rects.map((r) => (
          <rect
            key={r.key}
            x="0"
            width="200"
            y={r.y}
            height={r.height + 1}
            fill={r.color}
            opacity="0.9"
            style={{ transition: "y 500ms cubic-bezier(.2,.9,.3,1), height 500ms cubic-bezier(.2,.9,.3,1), fill 300ms" }}
          />
        ))}
        {base && (
          <>
            <rect x="72" y={surface + 26} width="30" height="30" rx="6" fill="#fff" opacity="0.18" transform={`rotate(-12 87 ${surface + 41})`} style={{ transition: "y 500ms" }} />
            <rect x="104" y={surface + 44} width="28" height="28" rx="6" fill="#fff" opacity="0.14" transform={`rotate(10 118 ${surface + 58})`} style={{ transition: "y 500ms" }} />
          </>
        )}
        {has("soda") &&
          [60, 80, 95, 115, 130, 140].map((cx, i) => <circle key={cx} cx={cx} cy={surface + 30 + ((i * 37) % 120)} r={2 + (i % 3)} fill="#fff" opacity="0.35" />)}
        {has("shimmer") &&
          [70, 90, 110, 125, 85, 135].map((cx, i) => <circle key={cx} cx={cx} cy={surface + 20 + ((i * 53) % 150)} r="1.6" fill="#e9cf7a" opacity="0.9" />)}
      </g>

      <path d="M42 34 L158 34 L147 250 Q146 262 134 262 L66 262 Q54 262 53 250 Z" fill="url(#glass-shine)" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2.5" />
      <path d="M53 270 L147 270" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="2" strokeLinecap="round" />
      {has("chilli") && <path d="M42 34 L158 34" stroke="#d32f2f" strokeWidth="5" strokeLinecap="round" />}
      {has("mint") && (
        <g transform="translate(140 18) rotate(25)">
          <path d="M0 0 C 10 -14, 26 -8, 22 8 C 12 10, 2 8, 0 0 Z" fill="#4caf50" />
          <path d="M0 0 L 18 4" stroke="#2e7d32" strokeWidth="1.2" />
        </g>
      )}
      {!base && (
        <text x="100" y="160" textAnchor="middle" fill="#ffffff" opacity="0.35" fontSize="13" fontFamily="inherit">
          Pick a base
        </text>
      )}
    </svg>
  );
}
