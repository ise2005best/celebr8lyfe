import { NextResponse, type NextRequest } from "next/server";
import { isLoungeDevice, LOUNGE_COOKIE } from "@/lib/device-token";

// The kiosk and the staff screens open only on the lounge's own devices (set up once at /setup). Anyone else, such
// as a guest who types /waiter on their phone, sees a neutral page and can't reach the PIN keypad or place kiosk
// orders. Server actions on these pages are POSTs to the same paths, so they're covered too; each action still
// checks its own staff session.
export function proxy(request: NextRequest) {
  if (isLoungeDevice(request.cookies.get(LOUNGE_COOKIE)?.value)) return NextResponse.next();
  if (request.method !== "GET" && request.method !== "HEAD") return new NextResponse("This device isn't set up for the lounge.", { status: 403 });
  return NextResponse.rewrite(new URL("/lounge-only", request.url));
}

export const config = {
  matcher: ["/kiosk/:path*", "/waiter/:path*", "/station/:path*", "/reservations/:path*"],
};
