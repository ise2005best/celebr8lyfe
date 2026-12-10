import type { DrinkOption } from "@/lib/types";

// Which glass a base is served in, and how the drink fills it.

export type GlassKind = "highball" | "rocks" | "coupe";

/** The glass follows the base: whisky in a short tumbler, tequila in a coupe, everything else tall. */
export function glassFor(base: DrinkOption | undefined): GlassKind {
  const name = base?.name.toLowerCase() ?? "";
  if (/bourbon|whisk|scotch|brandy|cognac/.test(name)) return "rocks";
  if (/tequila|mezcal/.test(name)) return "coupe";
  return "highball";
}

export const GLASS_LABEL: Record<GlassKind, string> = { highball: "tall glass", rocks: "short tumbler", coupe: "coupe" };

export type Layer = { key: string; color: string; from: number; to: number };

export type DrinkFill = {
  /** Fill level as a share of the glass's usable height (0 = empty). */
  level: number;
  /** Bottom-up colour bands, in the same 0..level scale. */
  layers: Layer[];
  ice: boolean;
  soda: boolean;
  shimmer: boolean;
  mint: boolean;
  chilli: boolean;
};

const has = (opts: DrinkOption[], word: string) => opts.some((o) => o.name.toLowerCase().includes(word));

/** Base first (about half the glass), then a band per flavour, then a thin top for soda or honey. */
export function drinkFill(chosen: DrinkOption[]): DrinkFill {
  const base = chosen.find((o) => o.type === "base");
  const flavours = chosen.filter((o) => o.type === "flavour");
  const addOns = chosen.filter((o) => o.type === "add_on");
  const empty = { level: 0, layers: [], ice: false, soda: false, shimmer: false, mint: false, chilli: false };
  if (!base) return empty;

  const layers: Layer[] = [];
  let y = 0;
  const push = (key: string, color: string, h: number) => {
    layers.push({ key, color, from: y, to: y + h });
    y += h;
  };
  push(base.id, base.color, flavours.length ? 0.46 : 0.62);
  flavours.forEach((f) => push(f.id, f.color, 0.36 / flavours.length));
  if (has(addOns, "honey")) push("honey", "#e6a817", 0.06);
  if (has(addOns, "soda")) push("soda", "#eef4f6", 0.08);
  else if (addOns.length && !has(addOns, "honey")) push("top", layers[layers.length - 1].color, 0.04);

  const glass = glassFor(base);
  return {
    level: Math.min(0.94, y),
    layers,
    ice: glass !== "coupe",
    soda: has(addOns, "soda"),
    shimmer: has(addOns, "shimmer"),
    mint: has(addOns, "mint"),
    chilli: has(addOns, "chilli"),
  };
}

/** Colour of the drink at height t (0..1 of max fill), blending softly across band edges. */
export function colorAt(layers: Layer[], t: number, soft = 0.05): string {
  if (!layers.length) return "#ffffff";
  let idx = layers.findIndex((l) => t < l.to);
  if (idx === -1) idx = layers.length - 1;
  const here = layers[idx];
  const next = layers[idx + 1];
  const prev = layers[idx - 1];
  if (next && here.to - t < soft) return mix(here.color, next.color, 0.5 * (1 - (here.to - t) / soft));
  if (prev && t - here.from < soft) return mix(prev.color, here.color, 0.5 + 0.5 * ((t - here.from) / soft));
  return here.color;
}

function mix(a: string, b: string, k: number): string {
  const pa = parse(a);
  const pb = parse(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function parse(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}
