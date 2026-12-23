/**
 * Lớp phủ (ngăn việc, phiếu sửa, khung file toàn màn hình): nút Back của điện thoại đóng lớp trên cùng thay vì rời trang,
 * đóng xong thì con trỏ về đúng nút vừa bấm. Mỗi lớp thêm một bước lịch sử cùng địa chỉ, state.lop = độ sâu.
 */
import { useEffect, useRef } from 'react';

interface Lop { dong: () => boolean | void }
const chong: Lop[] = [];
const sau = () => (history.state as { lop?: number } | null)?.lop ?? 0;
const day = () => history.pushState({ ...(history.state as object | null), lop: chong.length }, '');

if (typeof window !== 'undefined') {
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
    const truoc = document.activeElement as HTMLElement | null;
    const l: Lop = { dong: () => f.current() };
    chong.push(l);
    const muc = chong.length;
    day();
    return () => {
      const i = chong.indexOf(l);
      if (i >= 0) chong.splice(i, 1);
      if (sau() === muc) history.back();
      if (truoc?.isConnected) requestAnimationFrame(() => { if (document.activeElement === document.body || !document.activeElement) truoc.focus({ preventScroll: true }); });
    };
  }, [mo]);
}

/** chờ bước lịch sử của lớp vừa đóng lùi xong, rồi mới được đổi địa chỉ */
export async function luiXong() {
  for (let i = 0; i < 40 && sau() > chong.length; i++) await new Promise(r => setTimeout(r, 15));
}
