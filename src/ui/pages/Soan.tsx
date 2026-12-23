import { useEffect, useState } from 'react';
import { ngayCua, ngayGon, THU, THU_TEN, type Thu } from '../../khgd/lich';
import { useChat } from '../chat';
import { khoang, useLich } from '../lich';
import { moFile, thamSo } from '../router';
import { useSession } from '../session';

type Loai = 'kh-ngay' | 'kh-tuan' | 'cth' | 'khgd';
const LOAI: { id: Loai; ten: string; mo: string }[] = [
  { id: 'kh-ngay', ten: 'Kế hoạch ngày', mo: 'Các tiết sáng, chiều của từng ngày' },
  { id: 'kh-tuan', ten: 'Kế hoạch tuần', mo: 'Bốn khối cả tuần và bảng năm ngày' },
  { id: 'cth', ten: 'Chương trình học', mo: 'Phân công đề tài cả chủ đề' },
  { id: 'khgd', ten: 'Kế hoạch giáo dục', mo: 'Mục tiêu, mạng nội dung, mạng hoạt động' },
];

/** Soạn kế hoạch: chọn vài mục rồi nhờ trợ lý viết, hoặc dựng khung ngay không cần AI */
export default function Soan() {
  const { ds, nay, sau, loi } = useLich();
  const { nho, busy } = useChat();
  const { program, passcode } = useSession();
  const [loai, setLoai] = useState<Loai>('kh-ngay');
  const [tuan, setTuan] = useState<number>(() => +thamSo('tuan') || 0);
  const [so, setSo] = useState(0);
  const [bo, setBo] = useState<Set<Thu>>(new Set());
  const [them, setThem] = useState('');
  const [dang, setDang] = useState('');
  const [kq, setKq] = useState<{ id: string; ten: string; quyet: string[] } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { if (!tuan && nay) setTuan((sau ?? nay).tuan); if (!so && nay) setSo(ds.find(t => t.tuan === nay.cdDen + 1)?.so ?? nay.so); }, [nay, sau, ds, tuan, so]);
  useEffect(() => { setKq(null); setErr(''); }, [loai, tuan, so]);
  useEffect(() => setBo(new Set()), [tuan]);

  const t = ds.find(x => x.tuan === tuan);
  const cd = ds.filter((x, i) => ds.findIndex(y => y.so === x.so) === i);
  const c = cd.find(x => x.so === so);
  const theoTuan = loai === 'kh-ngay' || loai === 'kh-tuan';
  const hoc = t ? THU.filter(x => ngayCua(t, x)) : [];
  const chon = hoc.filter(x => !bo.has(x));
  const san = theoTuan ? !!t && (loai === 'kh-tuan' || chon.length > 0) : !!c;

  const cau = () => {
    if (!theoTuan) return `Soạn ${loai === 'cth' ? 'Chương trình học' : 'Kế hoạch giáo dục'} chủ đề ${c!.so}. ${c!.tenCd}`;
    if (loai === 'kh-tuan') return `Soạn kế hoạch tuần ${tuan}`;
    return `Soạn kế hoạch ngày tuần ${tuan}${chon.length < hoc.length ? `, chỉ ${chon.map(x => THU_TEN[x].toLowerCase()).join(', ')}` : ''}`;
  };
  const nhoEm = () => nho(`${cau()}${them.trim() ? `. ${them.trim()}` : ''}`);
  async function khung() {
    setErr(''); setKq(null); setDang('Đang dựng khung…');
    try {
    const { chayCongCu } = await import('../../agent/tools');
    const [ten, args] = theoTuan
      ? ['soan_ke_hoach', { loai, tuan, thu: loai === 'kh-ngay' && chon.length < hoc.length ? chon : undefined, dung_ai: false }] as const
      : loai === 'cth' ? ['soan_chuong_trinh_hoc', { chu_de: so }] as const : ['soan_khgd_chu_de', { chu_de: so }] as const;
    const r = await chayCongCu(ten, args, { program, passcode, onStatus: setDang });
    const f = r.file as { id: string; ten: string } | undefined;
    if (!f) { setErr(String(r.loi ?? 'Chưa dựng được.')); return; }
    setKq({ ...f, quyet: Array.isArray(r.can_co_quyet) ? r.can_co_quyet.map(String) : [] });
    } catch (e) { setErr(`Chưa dựng được: ${(e as Error).message}`); } finally { setDang(''); }
  }

  return (
    <div className="trang">
      <header className="trang-dau"><h1>Soạn kế hoạch</h1></header>
      <fieldset className="chon-loai">
        <legend>Loại hồ sơ</legend>
        {LOAI.map(x => <label key={x.id} className={loai === x.id ? 'on' : ''}><input type="radio" name="loai" checked={loai === x.id} onChange={() => setLoai(x.id)} /><span><b>{x.ten}</b><span>{x.mo}</span></span></label>)}
      </fieldset>
      {theoTuan ? (
        <label className="field"><span>Tuần</span>
          <select value={tuan} onChange={e => setTuan(+e.target.value)}>
            {cd.map(x => <optgroup key={x.so} label={`Chủ đề ${x.so}: ${x.tenCd}`}>{ds.filter(y => y.so === x.so).map(y => <option key={y.tuan} value={y.tuan}>Tuần {y.tuan}: {y.nhanh} ({khoang(y)})</option>)}</optgroup>)}
          </select>
        </label>
      ) : (
        <label className="field"><span>Chủ đề</span>
          <select value={so} onChange={e => setSo(+e.target.value)}>{cd.map(x => <option key={x.so} value={x.so}>Chủ đề {x.so}: {x.tenCd} (tuần {x.cdTu} đến {x.cdDen})</option>)}</select>
        </label>
      )}
      {loai === 'kh-ngay' && t && (
        <fieldset className="ngay-chon"><legend>Các ngày</legend>
          {hoc.map(x => <label key={x} className="check"><input type="checkbox" checked={!bo.has(x)} onChange={() => setBo(s => { const n = new Set(s); if (n.has(x)) n.delete(x); else n.add(x); return n; })} /><span>{THU_TEN[x]} {ngayGon(ngayCua(t, x)!)}</span></label>)}
        </fieldset>
      )}
      <label className="field"><span>Dặn thêm (không bắt buộc)</span><textarea rows={2} value={them} onChange={e => setThem(e.target.value)} placeholder="Ví dụ: thứ Tư dạy hát, có trò chơi vận động ngoài sân" /></label>
      <div className="hanh">
        <button className="btn primary" disabled={!san || busy} onClick={nhoEm}>Nhờ em soạn</button>
        <button className="btn" disabled={!san || !!dang} onClick={() => void khung()}>{dang || 'Chỉ dựng khung'}</button>
      </div>
      {loi && <p className="err" role="alert">{loi}</p>}
      {busy && <p className="note" role="status">Em đang làm một việc khác. Xong việc đó cô mới nhờ em soạn tiếp được; “Chỉ dựng khung” thì làm ngay được.</p>}
      {theoTuan && t && !san && <p className="note">Cô chọn ít nhất một ngày nhé.</p>}
      <p className="note">Nhờ em soạn: có AI viết nội dung, mất vài phút. Chỉ dựng khung: xong ngay, chỗ chưa có giáo án cũ để trống cho cô điền, không theo lời dặn thêm.</p>
      {err && <p className="err" role="alert">{err}</p>}
      {kq && (
        <section className="xong-khung" role="status">
          <h2>Đã dựng xong</h2>
          <div className="hanh"><button className="btn primary" onClick={() => moFile(kq.id)}>Mở {kq.ten}</button></div>
          {kq.quyet.length > 0 && <><h3>Cần cô quyết</h3><ul className="cham">{kq.quyet.map((q, i) => <li key={i}>{q}</li>)}</ul></>}
        </section>
      )}
    </div>
  );
}
