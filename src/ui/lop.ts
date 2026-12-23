/**
 * Lớp phủ (ngăn việc, phiếu sửa, khung file toàn màn hình): nút Back của điện thoại đóng lớp trên cùng thay vì rời trang,
 * đóng xong thì con trỏ về đúng nút vừa bấm. Mỗi lớp thêm một bước lịch sử cùng địa chỉ, state.lop = độ sâu.
 */
import { useEffect, useRef } from 'react';

interface Lop { dong: () => boolean | void }
const chong: Lop[] = [];
const sau = () => (history.state as { lop?: number } | null)?.lop ?? 0;
const day = () => history.pushState({ ...(history.state as object | null), lop: chong.length }, '');

/** nút cô vừa bấm: nhớ riêng, vì lúc lớp mở ra phần nền đã bị khoá và mất con trỏ rồi */
let cuoi: HTMLElement | null = null;
export const nutVuaBam = () => cuoi;
export const traConTro = (e: HTMLElement | null) => {
  // con trỏ đã sang chỗ khác (vd ô nhập tin) thì để yên
  if (e?.isConnected) requestAnimationFrame(() => { const a = document.activeElement; if (!a || a === document.body || a.closest('.ben, .khung-xem, .ce-sheet')) e.focus({ preventScroll: true }); });
};

if (typeof window !== 'undefined') {
  document.addEventListener('focusin', e => { cuoi = e.target as HTMLElement; });
  // tải lại trang lúc đang mở một lớp: lớp đó không còn nữa
  if (sau()) history.replaceState({ ...(history.state as object), lop: 0 }, '');
  window.addEventListener('popstate', () => {
    while (chong.length > sau()) {
      const l = chong[chong.length - 1];
      if (l.dong() === false) { day(); return; } // cô chưa muốn đóng
      const i = chong.indexOf(l);
      if (i >= 0) chong.splice(i, 1);
    }
  });
}

/** `dong` trả false nếu cô chọn ở lại */
export function useLop(mo: boolean, dong: () => boolean | void) {
  const f = useRef(dong);
  f.current = dong;
  useEffect(() => {
    if (!mo) return;
    const truoc = nutVuaBam();
    const l: Lop = { dong: () => f.current() };
    chong.push(l);
    const muc = chong.length;
    day();
    return () => {
      const i = chong.indexOf(l);
      if (i >= 0) chong.splice(i, 1);
      if (sau() === muc) history.back();
      traConTro(truoc);
    };
  }, [mo]);
}

/** chờ bước lịch sử của lớp vừa đóng lùi xong, rồi mới được đổi địa chỉ */
export async function luiXong() {
  for (let i = 0; i < 40 && sau() > chong.length; i++) await new Promise(r => setTimeout(r, 15));
}

/** cuộn mượt, trừ khi máy của cô đặt giảm chuyển động */
export const kieuCuon = (): ScrollBehavior => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
