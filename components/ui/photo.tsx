import { photoUrl } from "@/lib/images";
import { cn } from "@/lib/cn";
import type { Station } from "@/lib/types";

// Warm, low-saturation tints so placeholders sit quietly next to real photos.
const TINTS = ["#5a3d22", "#3d4a2a", "#4a2a33", "#2a3f4a", "#4a4022", "#3a2a4a", "#2a4a3e", "#4a3326"];

function tintFor(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}

function Glyph({ station }: { station: Station }) {
  return station === "kitchen" ? (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-[28%] w-[28%]">
      <ellipse cx="24" cy="28" rx="18" ry="6" />
      <path d="M8 28c0-9 7-16 16-16s16 7 16 16" />
      <path d="M24 12v-3" strokeLinecap="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.4" className="h-[28%] w-[28%]">
      <path d="M12 8h24l-3 26a3 3 0 0 1-3 2.6H18A3 3 0 0 1 15 34L12 8Z" strokeLinejoin="round" />
      <path d="M13.2 18h21.6" />
      <path d="M20 40h8" strokeLinecap="round" />
    </svg>
  );
}

type Props = {
  photo: string | null | undefined;
  name: string;
  station?: Station;
  width: number;
  className?: string;
  priority?: boolean;
};

/** A menu photo at the requested width, or a styled placeholder when there is no photo yet. */
export function Photo({ photo, name, station = "bar", width, className, priority }: Props) {
  const src = photoUrl(photo, width);
  if (src) {
    return (
      // Photos come from Cloudinary (sized per screen) or, for samples, a fixed URL; next/image adds no value here.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className={cn("bg-raised object-cover", className)}
      />
    );
  }
  const tint = tintFor(name);
  return (
    <div
      role="img"
      aria-label={name}
      className={cn("flex items-center justify-center text-white/35", className)}
      style={{ background: `radial-gradient(120% 90% at 30% 20%, ${tint} 0%, #161616 70%)` }}
    >
      <Glyph station={station} />
    </div>
  );
}
