import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { cachNgay, dungLich, ngayGon, tuanHienTai, type TuanLich } from '../khgd/lich';

interface Lich { ds: TuanLich[]; nay: TuanLich | null; sau: TuanLich | null; loi: string }
const Ctx = createContext<Lich>({ ds: [], nay: null, sau: null, loi: '' });
export const useLich = () => useContext(Ctx);

/** lịch cả năm lấy từ file Chuẩn KHGD (bản cô nạp hoặc bản cài sẵn) */
export function LichProvider({ children }: { children: ReactNode }) {
  const [ds, setDs] = useState<TuanLich[]>([]);
  const [loi, setLoi] = useState('');
  const [homNay, setHomNay] = useState(() => new Date().toDateString());
  useEffect(() => {
    (async () => {
      const m = await import('../agent/engines/soan-chu-de');
      setDs(dungLich(await m.duLieuNam(), await m.chiTietNam()));
    })().catch(e => setLoi((e as Error).message));
    // máy để mở qua đêm: sang ngày mới thì tính lại tuần
    const on = () => setHomNay(new Date().toDateString());
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const v = useMemo<Lich>(() => {
    const nay = tuanHienTai(ds, new Date(homNay));
    return { ds, nay, sau: nay ? ds.find(t => t.tuan === nay.tuan + 1) ?? null : null, loi };
  }, [ds, homNay, loi]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export const khoang = (t: TuanLich) => `${ngayGon(t.tu)} đến ${ngayGon(t.den)}`;

/** vài dòng cho trợ lý biết “tuần này” là tuần nào */
export function nguCanhLich(l: Lich): string {
  if (!l.nay) return '';
  const ta = (t: TuanLich) => `tuần ${t.tuan} (${khoang(t)}/${t.den.getFullYear()}), nhánh “${t.nhanh}”, chủ đề ${t.so}. ${t.tenCd} (tuần ${t.cdTu}–${t.cdDen})`;
  const chua = cachNgay(l.nay.tu, new Date()) > 0;
  const ke = l.ds.find(t => t.tuan === l.nay!.cdDen + 1);
  return [
    `- ${chua ? 'Tuần học sắp tới' : 'Tuần đang học'}: ${ta(l.nay)}.`,
    l.sau ? `- Tuần kế tiếp: ${ta(l.sau)}.` : '',
    ke ? `- Chủ đề kế tiếp: chủ đề ${ke.so}. ${ke.tenCd}, từ tuần ${ke.tuan} (${ngayGon(ke.tu)}).` : '',
  ].filter(Boolean).join('\n');
}
