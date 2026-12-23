// Draws the app icons (home screen, browser tab) as PNGs: a "C8" mark, white and gold on black, in Geist.
// A placeholder until the lounge sends its logo. Needs the dev server (for the font): node scripts/make-icons.mjs [baseUrl]
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3001";
const out = (f) => new URL(`../${f}`, import.meta.url).pathname;

// size: output px; scale: mark height as a share of the canvas (maskable icons keep it inside the 80% safe zone).
const icons = [
  { file: "public/icons/icon-192.png", size: 192, scale: 0.5 },
  { file: "public/icons/icon-512.png", size: 512, scale: 0.5 },
  { file: "public/icons/icon-maskable-512.png", size: 512, scale: 0.38 },
  { file: "app/apple-icon.png", size: 180, scale: 0.46 },
  { file: "app/icon.png", size: 64, scale: 0.62 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${base}/kiosk`); // any app page: it loads Geist
await page.evaluate(() => document.fonts.ready);
for (const { file, size, scale } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.evaluate(
    ({ size, scale }) => {
      document.body.innerHTML = "";
      const el = document.createElement("div");
      el.style.cssText = `position:fixed;inset:0;width:${size}px;height:${size}px;background:#0a0a0a;display:flex;align-items:center;justify-content:center;
        font-family:var(--font-geist-sans);font-weight:700;font-size:${Math.round(size * scale)}px;letter-spacing:-0.06em;line-height:1;z-index:99999`;
      el.innerHTML = `<span style="color:#fff">C</span><span style="color:#c9a84c">8</span>`;
      document.body.appendChild(el);
    },
    { size, scale },
  );
  await page.screenshot({ path: out(file), clip: { x: 0, y: 0, width: size, height: size } });
  console.log("wrote", file);
}
await browser.close();
