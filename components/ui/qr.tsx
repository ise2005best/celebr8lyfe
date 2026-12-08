"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Crisp black-on-white QR code (renders as inline SVG). */
export function QR({ value, className, label }: { value: string; className?: string; label?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then((s) => {
      if (live) setSvg(s);
    });
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={label ?? "QR code"}
      className={className}
      // The SVG is generated locally from our own URL, not user content.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
