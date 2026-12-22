import type { ReactNode } from 'react';

const P = {
  'tro-ly': <path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 20l1.3-3.7C4.4 15 3.5 13.1 3.5 11 3.5 7.1 7.3 4 12 4z" />,
  'thu-vien': <path d="M3.5 18.5v-13h6l2 2.5h9v10.5z" />,
  'cong-cu': <><path d="M4 20l1-4L16.5 4.5l3 3L8 19z" /><path d="M14 7l3 3" /></>,
  soat: <><path d="M6 3.5h12v17H6z" /><path d="M9 12l2.2 2.2L15.5 10" /></>,
  soan: <><path d="M6 3.5h9l3 3v14H6z" /><path d="M9 11h6M9 15h6" /></>,
  slide: <><path d="M3.5 5h17v11h-17z" /><path d="M12 16v4M8.5 20h7" /></>,
  'danh-gia': <><path d="M3.5 5h17v14h-17z" /><path d="M3.5 10h17M9.5 10v9" /></>,
  'chuong-trinh': <><path d="M4 5.5h16v14H4z" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  tuan: null,
  them: <path d="M12 5v14M5 12h14" />,
  gui: <path d="M12 19V5.5M6 11l6-6 6 6" />,
  dung: <path d="M7 7h10v10H7z" fill="currentColor" />,
  kem: <path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8L9.8 17.3a1.8 1.8 0 0 1-2.6-2.6L14.5 7.5" />,
  dong: <path d="M6 6l12 12M18 6 6 18" />,
  taive: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  lui: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  toi: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  xong: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  gio: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5.5l3.5 2" /></>,
  chep: <><path d="M8.5 8.5h11v11h-11z" /><path d="M15.5 8.5v-4h-11v11h4" /></>,
  lai: <><path d="M5 12a7 7 0 1 0 2.2-5.1" /><path d="M4.5 4.5v4h4" /></>,
  xoa: <path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7" />,
} satisfies Record<string, ReactNode>;
export type IconId = keyof typeof P;

export function Icon({ id, size = 22 }: { id: IconId; size?: number }) {
  return <svg className="ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{P[id]}</svg>;
}
