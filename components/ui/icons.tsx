import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const IconBack = (p: P) => (<svg {...base} {...p}><path d="M15 5l-7 7 7 7" /></svg>);
export const IconArrowLeft = (p: P) => (<svg {...base} {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>);
export const IconArrow = (p: P) => (<svg {...base} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);
export const IconPlus = (p: P) => (<svg {...base} {...p}><path d="M12 5v14M5 12h14" /></svg>);
export const IconMinus = (p: P) => (<svg {...base} {...p}><path d="M5 12h14" /></svg>);
export const IconChevron = (p: P) => (<svg {...base} {...p}><path d="M9 5l7 7-7 7" /></svg>);
export const IconDelete = (p: P) => (<svg {...base} {...p}><path d="M9 5h11v14H9l-6-7 6-7Z" /><path d="M12.5 9.5l5 5M17.5 9.5l-5 5" /></svg>);
export const IconCheck = (p: P) => (<svg {...base} {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
export const IconX = (p: P) => (<svg {...base} {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>);
export const IconBag = (p: P) => (<svg {...base} {...p}><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>);
export const IconGlass = (p: P) => (<svg {...base} {...p}><path d="M6 3h12l-1.5 16a2 2 0 0 1-2 1.8h-5a2 2 0 0 1-2-1.8L6 3Z" /><path d="M6.6 9h10.8" /></svg>);
export const IconSpark = (p: P) => (<svg {...base} {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></svg>);
export const IconCalendar = (p: P) => (<svg {...base} {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>);
export const IconStore = (p: P) => (<svg {...base} {...p}><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5.5 12v8h13v-8" /></svg>);
export const IconCrown = (p: P) => (<svg {...base} {...p}><path d="M4 8l4 4 4-7 4 7 4-4-2 11H6L4 8Z" /></svg>);
export const IconClock = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>);
export const IconBell = (p: P) => (<svg {...base} {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>);
export const IconReceipt = (p: P) => (<svg {...base} {...p}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></svg>);
export const IconPhone = (p: P) => (<svg {...base} {...p}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>);
export const IconBank = (p: P) => (<svg {...base} {...p}><path d="M3 9.5 12 4l9 5.5M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18" /></svg>);
export const IconUser = (p: P) => (<svg {...base} {...p}><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></svg>);
export const IconLock = (p: P) => (<svg {...base} {...p}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>);
export const IconTrash = (p: P) => (<svg {...base} {...p}><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></svg>);
export const IconChat = (p: P) => (<svg {...base} {...p}><path d="M4 5h16v11H9l-5 4V5Z" /></svg>);
export const IconLogout = (p: P) => (<svg {...base} {...p}><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" /></svg>);
export const IconCard = (p: P) => (<svg {...base} {...p}><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h3" /></svg>);
export const IconGrid = (p: P) => (<svg {...base} {...p}><rect x="4" y="4" width="6.5" height="6.5" rx="1" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" /></svg>);
export const IconBox = (p: P) => (<svg {...base} {...p}><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" /></svg>);
export const IconQr = (p: P) => (<svg {...base} {...p}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2.5v2.5M20 14v.01M14 20h.01M17 20h3v-3" /></svg>);
export const IconWifiOff = (p: P) => (<svg {...base} {...p}><path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.7M19 12.9a10 10 0 0 0-2.3-1.6M2 9.3a15 15 0 0 1 4.1-2.6M22 9.3A15 15 0 0 0 11 5.1M12 20h.01" /></svg>);
// The v2 Figma's "More" button on a bill line (waiter tablet, 22 Dec): three dots, 20 px.
export const IconMore = (p: P) => (<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}><circle cx="10" cy="10" r="0.83" /><circle cx="15.83" cy="10" r="0.83" /><circle cx="4.17" cy="10" r="0.83" /></svg>);
// The v2 Figma's search field icon (Stock, 22 Dec): its own 18 px drawing.
export const IconSearch = (p: P) => (<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}><path d="M13.5 8.25C13.5 11.1495 11.1495 13.5 8.25 13.5C5.35051 13.5 3 11.1495 3 8.25C3 5.35051 5.35051 3 8.25 3C11.1495 3 13.5 5.35051 13.5 8.25Z" /><path d="M15.75 15.75L12.525 12.525" /></svg>);
// The v2 Figma's low-stock warning (bar and kitchen, 22 Dec): its own 22 px drawing, coloured by the alert.
export const IconWarning = (p: P) => (<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}><path d="M9.44167 3.575L1.65 16.5C1.49028 16.7766 1.40557 17.09 1.40426 17.4094C1.40295 17.7287 1.48509 18.0429 1.64254 18.3208C1.79999 18.5986 2.02729 18.8305 2.30192 18.9935C2.57656 19.1565 2.88901 19.2449 3.20833 19.25H18.7917C19.111 19.2449 19.4234 19.1565 19.6981 18.9935C19.9727 18.8305 20.2 18.5986 20.3575 18.3208C20.5149 18.0429 20.597 17.7287 20.5957 17.4094C20.5944 17.09 20.5097 16.7766 20.35 16.5L12.5583 3.575C12.3939 3.3097 12.1645 3.09077 11.8918 2.93894C11.6191 2.78712 11.3121 2.70743 11 2.70743C10.6879 2.70743 10.3809 2.78712 10.1082 2.93894C9.83552 3.09077 9.60609 3.3097 9.44167 3.575Z" /><path d="M11 8.25V11.9167M11 15.5833H11.0092" /></svg>);
