import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { coKb, dsTaiLieu, khop, KIEU_TEN, layTaiLieu, luuTaiLieu, NGUON_TEN, onKhoChange, taiVeId, TaiLieuTom, xoaTaiLieu } from '../../kho/db';
import { go, href } from '../router';
import { useSession } from '../session';
import FileIcon from '../FileIcon';

const LOC: { id: string; ten: string; khop: (t: TaiLieuTom) => boolean }[] = [
  { id: 'all', ten: 'Tất cả', khop: () => true },
  { id: 'kh', ten: 'Kế hoạch', khop: t => t.kieu === 'kh-ngay' || t.kieu === 'kh-tuan' || t.kieu === 'chuong-trinh' },
  { id: 'dg', ten: 'Đánh giá', khop: t => t.kieu.startsWith('danh-gia') || t.kieu === 'khgd' },
  { id: 'tl', ten: 'Trợ lý / máy tạo', khop: t => t.nguon === 'tro-ly' || t.nguon === 'soan' || t.nguon === 'soat' },
  { id: 'khac', ten: 'Khác', khop: t => !['kh-ngay', 'kh-tuan', 'chuong-trinh', 'khgd'].includes(t.kieu) && !t.kieu.startsWith('danh-gia') },
];

/** Kho tài liệu: mọi file cô tải lên và file trợ lý / máy soạn tạo ra, lưu trong trình duyệt của máy này */
export default function KhoPage() {
  const { addBuffer } = useSession();
  const [ds, setDs] = useState<TaiLieuTom[] | null>(null);
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState('all');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [dung, setDung] = useState<{ used: number; quota: number } | null>(null);
  const inp = useRef<HTMLInputElement>(null);

  const nap = useCallback(() => {
    dsTaiLieu().then(setDs).catch(e => { setErr((e as Error).message); setDs([]); });
    navigator.storage?.estimate?.().then(e => setDung({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => undefined);
  }, []);
  useEffect(() => { nap(); return onKhoChange(nap); }, [nap]);

  // tìm theo cả nội dung: cần chữ đầy đủ nên đọc lười khi có từ khoá
  const [textMap, setTextMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!q.trim() || !ds) return;
    let huy = false;
    (async () => {
      const m = new Map<string, string>();
      for (const t of ds) { const f = await layTaiLieu(t.id); if (f) m.set(t.id, f.text); }
      if (!huy) setTextMap(m);
    })();
    return () => { huy = true; };
  }, [q, ds]);

  const loc1 = LOC.find(l => l.id === loc) ?? LOC[0];
  const list = useMemo(() => (ds ?? []).filter(loc1.khop).map(t => ({ t, d: khop({ ten: t.ten, kieu: t.kieu, tuan: t.tuan, text: textMap.get(t.id) ?? t.trich }, q) }))
    .filter(x => x.d > 0).sort((a, b) => (q ? b.d - a.d : 0) || b.t.ngay - a.t.ngay).map(x => x.t), [ds, loc1, q, textMap]);

  async function them(files: FileList | null) {
    setErr(''); setBusy(true);
    try {
      for (const f of [...(files ?? [])]) {
        if (f.size > 30 * 1048576) { setErr(`${f.name} lớn quá 30 MB, không lưu.`); continue; }
        await luuTaiLieu(f.name, await f.arrayBuffer(), 'tai-len');
      }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function soat(id: string) { const t = await layTaiLieu(id); if (t) { await addBuffer(t.ten, t.data); go('soat'); } }
  async function xoa(t: TaiLieuTom) {
    if (!confirm(`Xoá “${t.ten}” khỏi kho của trình duyệt này? Không lấy lại được (file đã tải về máy thì vẫn còn).`)) return;
    await xoaTaiLieu(t.id);
  }
  const hoi = (t: TaiLieuTom) => { window.location.hash = `${href('tro-ly')}?id=${encodeURIComponent(t.id)}&q=${encodeURIComponent(t.loai === 'docx' ? 'Cô xem giúp file này' : 'File này có gì?')}`; };

  return (
    <div className="home kho">
      <header className="hello">
        <h1>Kho tài liệu</h1>
        <p className="sub">Mọi file cô tải lên và file trợ lý, máy soạn tạo ra. Lưu trong trình duyệt của máy này (không gửi lên mạng); mỗi lần tạo là một bản mới, không ghi đè.</p>
      </header>

      <section className={`bigdrop small ${over ? 'over' : ''}`} role="button" tabIndex={0}
        onClick={() => inp.current?.click()}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.current?.click(); } }}
        onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); void them(e.dataTransfer.files); }}>
        <strong>{busy ? 'Đang lưu…' : 'Thêm tài liệu'}</strong>
        <span>Giáo án, kế hoạch, bảng đánh giá, file Chuẩn… (Word, Excel, PDF). Kéo vào đây, hoặc <u>bấm để chọn file</u></span>
        <input ref={inp} type="file" accept=".docx,.xlsx,.pdf" multiple hidden onChange={e => { void them(e.target.files); e.target.value = ''; }} />
      </section>
      {err && <p className="err" role="alert">{err}</p>}

      <section className="block">
        <input className="kho-q" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo tên hoặc nội dung (vd: tuần 12, Động vật, bật xa)" aria-label="Tìm tài liệu" />
        <div className="segbar" role="tablist" aria-label="Lọc">
          {LOC.map(l => <button key={l.id} role="tab" aria-selected={loc === l.id} className={`seg ${loc === l.id ? 'on' : ''}`} onClick={() => setLoc(l.id)}>{l.ten}<em>{(ds ?? []).filter(l.khop).length}</em></button>)}
        </div>
        {ds === null ? <p className="note">Đang mở kho…</p> : !list.length ? (
          <p className="note">{ds.length ? 'Không có tài liệu khớp.' : 'Kho còn trống. File cô soát, file đánh giá và file trợ lý tạo sẽ tự vào đây.'}</p>
        ) : (
          <ul className="kho-list">
            {list.map(t => (
              <li key={t.id} className="kho-item">
                <FileIcon loai={t.loai} />
                <span className="kho-main">
                  <span className="kho-ten">{t.ten}</span>
                  <span className="meta">{KIEU_TEN[t.kieu] ?? t.kieu}{t.tuan ? ` · tuần ${t.tuan}` : ''} · {NGUON_TEN[t.nguon]} · {new Date(t.ngay).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} · {coKb(t.kichThuoc)}</span>
                </span>
                <span className="kho-btns">
                  <button className="btn sm" onClick={() => taiVeId(t.id)}>Tải về</button>
                  {t.loai === 'docx' && <button className="btn sm" onClick={() => soat(t.id)}>Soát</button>}
                  <button className="btn sm" onClick={() => hoi(t)}>Hỏi trợ lý</button>
                  <button className="btn sm ghost" onClick={() => xoa(t)} aria-label={`Xoá ${t.ten}`}>Xoá</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {dung && dung.quota > 0 && <p className="note">Đang dùng {coKb(dung.used)} bộ nhớ trình duyệt. Xoá dữ liệu trình duyệt sẽ mất kho này, file quan trọng cô nhớ tải về máy.</p>}
      </section>
    </div>
  );
}
