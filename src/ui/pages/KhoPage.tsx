import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { coKb, dsTaiLieu, khoiPhuc, khop, KIEU_TEN, luuNeuMoi, NGUON_TEN, onKhoChange, saoLuu, taiVeId, TaiLieuTom, tatCaChu, xoaTaiLieu } from '../../kho/db';
import { useChat } from '../chat';
import FileIcon from '../FileIcon';
import { Icon } from '../Icons';
import { go, moFile, useXem } from '../router';

const LOC: { id: string; ten: string; khop: (t: TaiLieuTom) => boolean }[] = [
  { id: 'all', ten: 'Tất cả', khop: () => true },
  { id: 'kh', ten: 'Kế hoạch', khop: t => t.kieu === 'kh-ngay' || t.kieu === 'kh-tuan' || t.kieu === 'chuong-trinh' },
  { id: 'dg', ten: 'Đánh giá', khop: t => t.kieu.startsWith('danh-gia') || t.kieu === 'khgd' },
  { id: 'tl', ten: 'Em làm', khop: t => t.nguon !== 'tai-len' },
];

export default function KhoPage() {
  const { themKem } = useChat();
  const xem = useXem();
  const [ds, setDs] = useState<TaiLieuTom[] | null>(null);
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState('all');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [hoi, setHoi] = useState('');
  const inp = useRef<HTMLInputElement>(null), inpZip = useRef<HTMLInputElement>(null);

  const nap = useCallback(() => { dsTaiLieu().then(setDs).catch(e => { setErr((e as Error).message); setDs([]); }); }, []);
  useEffect(() => { nap(); return onKhoChange(nap); }, [nap]);

  // tìm cả trong nội dung: đọc chữ đầy đủ một lần, khi bắt đầu gõ
  const [chu, setChu] = useState<Map<string, string>>(new Map());
  const dangTim = !!q.trim();
  useEffect(() => {
    if (!dangTim) return;
    let huy = false;
    tatCaChu().then(l => { if (!huy) setChu(new Map(l.map(t => [t.id, t.text]))); }).catch(() => undefined);
    return () => { huy = true; };
  }, [dangTim, ds]);

  const loc1 = LOC.find(l => l.id === loc) ?? LOC[0];
  const list = useMemo(() => (ds ?? []).filter(loc1.khop).map(t => ({ t, d: khop({ ten: t.ten, kieu: t.kieu, tuan: t.tuan, text: chu.get(t.id) ?? t.trich }, q) }))
    .filter(x => x.d > 0).sort((a, b) => (q ? b.d - a.d : 0) || b.t.ngay - a.t.ngay).map(x => x.t), [ds, loc1, q, chu]);

  async function them(files: FileList | null) {
    setErr(''); setMsg('');
    const ds = [...(files ?? [])];
    if (ds.length === 1 && /\.zip$/i.test(ds[0].name)) { await lay(ds[0]); return; } // kéo file sao lưu vào trang
    let n = 0;
    const hong: string[] = [], co: string[] = [];
    for (const f of ds) {
      if (/\.(doc|xls)$/i.test(f.name)) { hong.push(`“${f.name}” là kiểu file đời cũ. Cô mở bằng Word hoặc Excel, chọn Lưu thành (Save As) kiểu .docx hoặc .xlsx rồi thêm lại nhé.`); continue; }
      if (f.size > 30 * 1048576) { hong.push(`“${f.name}” lớn quá 30 MB, chưa thêm được.`); continue; }
      setBusy(`Đang thêm ${f.name}…`);
      try { if (await luuNeuMoi(f.name, await f.arrayBuffer(), 'tai-len')) n++; else co.push(f.name); } catch (e) { hong.push((e as Error).message); }
    }
    setBusy(''); setErr(hong.join('\n'));
    setMsg([n ? `Đã thêm ${n} file.` : '', co.length ? `${co.length > 1 ? `${co.length} file` : `“${co[0]}”`} đã có sẵn nên em không thêm lại.` : ''].filter(Boolean).join(' '));
    if (n) { setLoc('all'); setQ(''); }
  }
  async function cat() {
    setErr(''); setBusy('Đang gói file sao lưu…');
    try {
      const url = URL.createObjectURL(await saoLuu()), a = document.createElement('a');
      a.href = url; a.download = `Sao luu tai lieu ${new Date().toISOString().slice(0, 10)}.zip`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setMsg('Đã tải file sao lưu. Cô cất vào Google Drive hoặc USB.');
    } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }
  async function lay(f: File | undefined) {
    if (!f) return;
    setErr(''); setMsg(''); setBusy('Đang khôi phục…');
    try { const r = await khoiPhuc(f); setMsg(`Đã thêm lại ${r.themFile} file và ${r.themChat} việc.${r.boQua ? ` ${r.boQua} file đã có sẵn nên bỏ qua.` : ''}${r.hong ? ` ${r.hong} file bị hỏng trong gói nên không lấy lại được.` : ''}`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }
  const nhoEm = (t: TaiLieuTom) => { themKem({ id: t.id, ten: t.ten }); go('tro-ly'); };

  return (
    <div className={`trang rong kho ${over ? 'over' : ''}`}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={e => { e.preventDefault(); setOver(false); void them(e.dataTransfer.files); }}>
      <header className="trang-dau co-nut">
        <h1>Tài liệu</h1>
        <button className="btn primary" onClick={() => inp.current?.click()}><Icon id="them" size={18} />Thêm file</button>
        <input ref={inp} type="file" accept=".docx,.xlsx,.pdf,.doc,.xls" multiple hidden onChange={e => { void them(e.target.files); e.target.value = ''; }} />
      </header>
      <input className="tim" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo tên hoặc chữ trong file" aria-label="Tìm tài liệu" />
      <div className="segbar" role="tablist" aria-label="Lọc">
        {LOC.map(l => <button key={l.id} role="tab" aria-selected={loc === l.id} className={`seg ${loc === l.id ? 'on' : ''}`} onClick={() => setLoc(l.id)}>{l.ten} <em>{(ds ?? []).filter(l.khop).length}</em></button>)}
      </div>
      {busy && <p className="note" role="status">{busy}</p>}
      {msg && !busy && <p className="tot" role="status">{msg}</p>}
      {err && <p className="err nhieu-dong" role="alert">{err}</p>}
      {ds === null ? <p className="note">Đang mở…</p> : !list.length ? (
        ds.length ? <div className="trong hanh"><span>{q.trim() ? `Không có file nào có chữ “${q.trim()}”${loc === 'all' ? '' : ` trong mục ${loc1.ten}`}.` : `Mục ${loc1.ten} chưa có file nào.`}</span><button className="btn nho" onClick={() => { setQ(''); setLoc('all'); }}>Xem tất cả</button></div> : <p className="trong">Chưa có file nào. Cô thêm giáo án cũ, kế hoạch đã duyệt vào đây, em sẽ lấy làm mẫu khi soạn.</p>
      ) : (
        <ul className="ds">
          {list.map(t => (
            <li key={t.id} className={xem === t.id ? 'on' : ''}>
              <button className="ds-mo" onClick={() => moFile(t.id)}>
                <FileIcon loai={t.loai} size={34} />
                <span><b>{t.ten}</b><span>{[KIEU_TEN[t.kieu] ?? t.kieu, NGUON_TEN[t.nguon], new Date(t.ngay).toLocaleDateString('vi-VN'), coKb(t.kichThuoc)].join(', ')}</span></span>
              </button>
              {hoi === t.id ? (
                <span className="ds-nut hoi-xoa"><span className="note">Xoá hẳn?</span><button className="btn nho" onClick={() => { void xoaTaiLieu(t.id); setHoi(''); }}>Xoá</button><button className="btn nho" autoFocus onClick={() => setHoi('')}>Giữ</button></span>
              ) : (
                <span className="ds-nut">
                  {t.loai !== 'khac' && t.loai !== 'pptx' && <button className="btn nho them" onClick={() => nhoEm(t)}>Nhờ em</button>}
                  <button className="nut-o them" onClick={() => void taiVeId(t.id)} aria-label={`Tải về ${t.ten}`} title="Tải về"><Icon id="taive" size={20} /></button>
                  <button className="nut-o" onClick={() => setHoi(t.id)} aria-label={`Xoá ${t.ten}`} title="Xoá"><Icon id="xoa" size={20} /></button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <section className="khoi cat">
        <h2>Cất và chuyển máy</h2>
        <p className="note">Tài liệu nằm trong trình duyệt của máy này. Khi cô nhờ em làm với file nào thì chữ của file đó mới được gửi cho AI; danh sách trẻ và bảng đánh giá thì không gửi. Xoá dữ liệu trình duyệt là mất tài liệu. Cô tải file sao lưu để cất, hoặc mở ở điện thoại, máy khác.</p>
        <div className="hanh">
          <button className="btn" disabled={!ds?.length || !!busy} onClick={() => void cat()}>Tải file sao lưu</button>
          <button className="btn" disabled={!!busy} onClick={() => inpZip.current?.click()}>Lấy lại từ file sao lưu</button>
          <input ref={inpZip} type="file" accept=".zip" hidden onChange={e => { void lay(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </section>
      {over && <div className="tha" aria-hidden="true">Thả file vào đây</div>}
    </div>
  );
}
