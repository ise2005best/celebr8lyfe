import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif, Inter, Plus_Jakarta_Sans } from "next/font/google";
import { ServiceWorker } from "@/components/pwa/service-worker";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Display serif for a few large headings only (agreed 10 Dec). Everything else is Geist.
const instrumentSerif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400" });
// The table QR follows the Figma (17 Dec): Plus Jakarta Sans for text, Inter for a few labels.
const jakarta = Plus_Jakarta_Sans({ variable: "--nf-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const inter = Inter({ variable: "--nf-inter", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "No. 8 Reserve", template: "%s · No. 8 Reserve" },
  description: "Order, track your tab and pay at No. 8 Reserve.",
  applicationName: "No. 8 Reserve",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "No. 8 Reserve" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NG" className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} ${jakarta.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
