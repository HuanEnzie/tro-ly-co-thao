import { useEffect, useState } from 'react';

/** các trang của ứng dụng; địa chỉ dạng #/soat (chạy được trên GitHub Pages, không cần máy chủ) */
export const ROUTES = [
  { id: 'tro-ly', path: '/tro-ly', label: 'Trợ lý' },
  { id: 'thu-vien', path: '/thu-vien', label: 'Tài liệu' },
  { id: 'cong-cu', path: '/cong-cu', label: 'Công cụ' },
  { id: 'soat', path: '/soat', label: 'Soát giáo án' },
  { id: 'soan', path: '/soan', label: 'Soạn kế hoạch' },
  { id: 'slide', path: '/slide', label: 'Làm slide' },
  { id: 'danh-gia', path: '/danh-gia', label: 'Đánh giá trẻ' },
  { id: 'chuong-trinh', path: '/chuong-trinh', label: 'Chương trình' },
  // địa chỉ cũ của trang đầu, nay là trang Trợ lý
  { id: 'tuan', path: '/tuan', label: 'Trang đầu' },
] as const;
export type RouteId = (typeof ROUTES)[number]['id'];
/** ba mục chính; các trang công cụ sáng mục “Công cụ” */
export const NAV: RouteId[] = ['tro-ly', 'thu-vien', 'cong-cu'];
export const navOf = (r: RouteId): RouteId => (NAV.includes(r) ? r : 'cong-cu');

const phan = () => {
  const [p, q] = window.location.hash.replace(/^#/, '').split('?');
  return { path: p || '/tro-ly', qs: new URLSearchParams(q ?? '') };
};
const read = (): RouteId => {
  const id = ROUTES.find(r => r.path === phan().path)?.id ?? 'tro-ly';
  return id === 'tuan' ? 'tro-ly' : id;
};
export const href = (id: RouteId) => `#${ROUTES.find(r => r.id === id)!.path}`;
export const go = (id: RouteId, qs = '') => { window.location.hash = href(id) + (qs ? `?${qs}` : ''); };
export const thamSo = (k: string) => phan().qs.get(k) ?? '';

export function useRoute(): RouteId {
  const [route, setRoute] = useState<RouteId>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

// ---------------------------------------------------------------- file đang mở bên cạnh: #/tro-ly?xem=<id>
let daDay = false; // khung xem do mình mở thêm một bước lịch sử: đóng bằng Back để nút Back của máy cũng đóng được
const doiHash = (h: string, thay: boolean) => {
  if (!thay) { window.location.hash = h; return; }
  history.replaceState(history.state, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};
/** chỗ cần cuộn tới khi mở một file (vd đoạn trợ lý vừa sửa) */
const chuY = new Map<string, string>();
export const layChuY = (id: string) => chuY.get(id);

export function moFile(id: string, o: { tim?: string; trang?: RouteId; thay?: boolean } = {}) {
  if (o.tim) chuY.set(id, o.tim);
  const dangXem = !!thamSo('xem');
  const p = o.trang ? href(o.trang) : `#${phan().path}`;
  if (!dangXem && !o.thay) daDay = true;
  doiHash(`${p}?xem=${encodeURIComponent(id)}`, dangXem || !!o.thay);
}
export function dongFile() {
  if (!thamSo('xem')) return;
  if (daDay) { daDay = false; history.back(); return; }
  doiHash(`#${phan().path}`, true);
}
export function useXem(): string {
  const [id, setId] = useState(() => thamSo('xem'));
  useEffect(() => {
    const on = () => { const x = thamSo('xem'); if (!x) daDay = false; setId(x); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return id;
}

export function useMedia(q: string) {
  const [ok, setOk] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q), on = () => setOk(m.matches);
    on(); m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return ok;
}
/** đủ rộng để mở file ngay cạnh khung chat */
export const RONG = '(min-width: 1100px)';
