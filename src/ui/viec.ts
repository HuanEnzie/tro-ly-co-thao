/** Hồ sơ cần chuẩn bị cho tuần tới / chủ đề tới, đối chiếu với file đã có trong Tài liệu. */
import { useEffect, useState } from 'react';
import { cachNgay, ngayGon, type TuanLich } from '../khgd/lich';
import { khongDau, onKhoChange, tatCaTaiLieu, type TaiLieu } from '../kho/db';
import { useLich } from './lich';

export interface Viec { id: string; ten: string; phu: string; nho: string; file: { id: string; ten: string } | null }

const gonTen = (s: string) => khongDau(s).replace(/[^a-z0-9]+/g, ' ').trim();
type T = Pick<TaiLieu, 'id' | 'ten' | 'kieu' | 'tuan' | 'text' | 'ngay'>;

export function dsViec(docs: T[], nay: TuanLich, sau: TuanLich | null, ds: TuanLich[], now = new Date()): Viec[] {
  const out: Viec[] = [];
  const tim = (f: (t: T) => boolean) => { const t = docs.filter(f).sort((a, b) => b.ngay - a.ngay)[0]; return t ? { id: t.id, ten: t.ten } : null; };
  // quy định của tổ: đẩy bài lên edoc trước 1 tuần
  const han = (t: TuanLich) => { const h = new Date(t.tu.getFullYear(), t.tu.getMonth(), t.tu.getDate() - 7); return cachNgay(h, now) < 0 ? `đã quá hạn đẩy edoc ${ngayGon(h)}` : `hạn đẩy edoc ${ngayGon(h)}`; };
  const chuaHoc = cachNgay(nay.tu, now) > 0; // cuối tuần, kỳ nghỉ: “nay” chính là tuần sắp dạy
  for (const t of chuaHoc ? [nay] : sau ? [sau] : []) {
    out.push({ id: `kt${t.tuan}`, ten: `Kế hoạch tuần ${t.tuan}`, phu: `${t.nhanh}, ${han(t)}`, nho: `Soạn kế hoạch tuần ${t.tuan}`, file: tim(d => d.kieu === 'kh-tuan' && d.tuan === t.tuan) });
    out.push({ id: `kn${t.tuan}`, ten: `Kế hoạch ngày tuần ${t.tuan}`, phu: `Thứ Hai ${ngayGon(t.tu)} đến ${ngayGon(t.den)}`, nho: `Soạn kế hoạch ngày tuần ${t.tuan}`, file: tim(d => d.kieu === 'kh-ngay' && d.tuan === t.tuan) });
  }
  const coTen = (d: T, cd: string) => { const k = gonTen(cd); return gonTen(d.ten).includes(k) || gonTen(d.text.slice(0, 3000)).includes(k); };
  const ke = ds.find(t => t.tuan === nay.cdDen + 1);
  if (ke && cachNgay(ke.tu, now) <= 28) {
    out.push({ id: `ct${ke.so}`, ten: `Chương trình học chủ đề ${ke.tenCd}`, phu: `Bắt đầu tuần ${ke.tuan}, ${ngayGon(ke.tu)}`, nho: `Soạn Chương trình học chủ đề ${ke.so}. ${ke.tenCd}`, file: tim(d => d.kieu === 'chuong-trinh' && coTen(d, ke.tenCd)) });
    out.push({ id: `kg${ke.so}`, ten: `Kế hoạch giáo dục chủ đề ${ke.tenCd}`, phu: 'Soạn sau Chương trình học để hai bản khớp nhau', nho: `Soạn Kế hoạch giáo dục chủ đề ${ke.so}. ${ke.tenCd}`, file: tim(d => /khgd|ke hoach giao duc/.test(gonTen(d.ten)) && d.kieu !== 'khgd' && coTen(d, ke.tenCd)) });
  }
  if (nay.cdDen - nay.tuan <= 1) out.push({ id: `dg${nay.so}`, ten: `Bảng đánh giá cuối chủ đề ${nay.tenCd}`, phu: `Chủ đề kết thúc tuần ${nay.cdDen}`, nho: `Tạo bảng đánh giá trẻ cuối chủ đề ${nay.so}. ${nay.tenCd}`, file: tim(d => d.kieu === 'danh-gia' && coTen(d, nay.tenCd)) });
  return out;
}

export function useViec(): Viec[] | null {
  const { nay, sau, ds } = useLich();
  const [v, setV] = useState<Viec[] | null>(null);
  useEffect(() => {
    if (!nay) return;
    let huy = false;
    const nap = () => { tatCaTaiLieu().catch(() => []).then(d => { if (!huy) setV(dsViec(d, nay, sau, ds)); }); };
    nap();
    const off = onKhoChange(nap);
    return () => { huy = true; off(); };
  }, [nay, sau, ds]);
  return v;
}
