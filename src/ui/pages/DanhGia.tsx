import { useEffect, useMemo, useRef, useState } from 'react';
import type { KetQuaCd } from '../../danhgia/bo-sung';
import { fmtNgay, KhgdData, LINH_VUC_TEN } from '../../khgd/types';
import { load, save } from '../storage';
import { luuNeuMoi, luuTaiLieu } from '../../kho/db';
import { moFile } from '../router';

/** lưu một bản vào kho tài liệu (lỗi lưu không làm hỏng việc tải về) */
const vaoKho = (p: Promise<unknown>) => { p.catch(() => undefined); };

const K_DATA = 'tlct.khgd';
const K_TRE = 'tlct.dsTre';
const K_CFG = 'tlct.dgCfg';
interface Cfg { lop: string; nguoiThucHien: string; phoHieuTruong: string }
const CFG0: Cfg = { lop: 'LỚP 5- 6 TUỔI SỐ 1 - TRƯỜNG CHÍNH', nguoiThucHien: '', phoHieuTruong: '' };

const readBuf = (f: File) => f.arrayBuffer();
const asBuf = (b: ArrayBuffer | Uint8Array) => (b instanceof Uint8Array ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer : b);
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** tải file về máy và trả lại đường dẫn để hiện link “tải lại” */
function download(buf: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([buf], { type: XLSX_MIME }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  return { url, name };
}

interface Xong { url: string; name: string; id?: string }
const DaTai = ({ d }: { d: Xong }) => <p className="tot" role="status">Đã tải <a href={d.url} download={d.name}>{d.name}</a>{d.id && <button className="btn nho" onClick={() => moFile(d.id!)}>Xem</button>}</p>;

/** ô chọn file: bấm hoặc kéo thả */
function Drop({ title, hint, busy, onFile, big }: { title: string; hint: string; busy?: boolean; onFile: (f: File) => void; big?: boolean }) {
  const inp = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <section className={`bigdrop ${big ? '' : 'small'} ${over ? 'over' : ''}`} role="button" tabIndex={0}
      onClick={() => inp.current?.click()}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.current?.click(); } }}
      onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
      <strong>{busy ? 'Đang đọc…' : title}</strong>
      <span>{hint} <u>bấm để chọn file</u></span>
      <input ref={inp} type="file" accept=".xlsx" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </section>
  );
}

export default function DanhGia() {
  const [data, setData] = useState<KhgdData | null>(() => load<KhgdData>(K_DATA));
  const [tre, setTre] = useState<string[]>(() => load<string[]>(K_TRE) ?? []);
  const [cfg, setCfg] = useState<Cfg>(() => ({ ...CFG0, ...(load<Cfg>(K_CFG) ?? {}) }));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  // chưa nạp file Chuẩn riêng: dùng bản cài sẵn (hoặc bản cô để trong Tài liệu)
  useEffect(() => { if (!data) import('../../agent/engines/soan-chu-de').then(m => m.duLieuNam()).then(setData).catch(e => setErr((e as Error).message)); }, [data]);
  useEffect(() => save(K_TRE, tre), [tre]);
  useEffect(() => save(K_CFG, cfg), [cfg]);

  async function docChuan(f: File) {
    setErr(''); setBusy('chuan');
    try {
      const { parseKhgd } = await import('../../khgd/parse');
      const buf = await readBuf(f);
      const d = await parseKhgd(buf, f.name);
      save(K_DATA, d); setData(d);
      vaoKho(luuNeuMoi(f.name, buf, 'tai-len'));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }

  return (
    <div className="trang dg">
      <header className="trang-dau">
        <h1>Đánh giá trẻ</h1>
        <p>Đúng mẫu cô đã nộp. Tên trẻ chỉ nằm trong máy này, không gửi lên mạng.</p>
      </header>
      {err && <p className="err" role="alert">{err}</p>}

      {!data ? (
        <Drop big title="Chọn file Chuẩn KHGD của tổ" hint="File Excel “Chuẩn-5T.KHGD+ Phiếu ĐG…”. Kéo vào đây hoặc" busy={busy === 'chuan'} onFile={docChuan} />
      ) : (
        <>
          <CuoiCd data={data} tre={tre} setTre={setTre} setErr={setErr} />
        </>
      )}
      <BoSung tre={tre} cfg={cfg} setCfg={setCfg} setErr={setErr} />
      {data && <FileChuan data={data} onDoi={docChuan} busy={busy === 'chuan'} />}
    </div>
  );
}

function FileChuan({ data, onDoi, busy }: { data: KhgdData; onDoi: (f: File) => void; busy: boolean }) {
  const inp = useRef<HTMLInputElement>(null);
  const loi = data.lech.filter(l => l.muc === 'loi'), xem = data.lech.filter(l => l.muc === 'xem');
  return (
    <section className="khoi">
      <div className="dg-row">
        <div className="dg-grow">
          <b>File Chuẩn: {data.tenFile}</b>
          <p className="note">Năm học {data.namHoc}, {data.chuDe.length} chủ đề, {Object.keys(data.nd).length} nội dung đánh giá, {data.tuan.length} tuần</p>
        </div>
        <button className="btn nho" onClick={() => inp.current?.click()} disabled={busy}>{busy ? 'Đang đọc…' : 'Đổi file'}</button>
        <input ref={inp} type="file" accept=".xlsx" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onDoi(f); }} />
      </div>
      {data.lech.length > 0 && (
        <details className="dg-lech">
          <summary><span className={loi.length ? 't-xem' : ''}>File Chuẩn có {loi.length} chỗ lệch{xem.length ? `, ${xem.length} chỗ nên xem` : ''}</span> <span className="note">em không tự sửa, cô quyết</span></summary>
          <ul>
            {[...loi, ...xem].map((l, i) => <li key={i} className={l.muc}><b>{l.noi}:</b> {l.chiTiet}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

function CuoiCd({ data, tre, setTre, setErr }: { data: KhgdData; tre: string[]; setTre: (t: string[]) => void; setErr: (s: string) => void }) {
  const [so, setSo] = useState<number>(() => {
    const hom = new Date(), t = hom.getFullYear() * 10000 + (hom.getMonth() + 1) * 100 + hom.getDate();
    return (data.chuDe.find(c => c.den.y * 10000 + c.den.m * 100 + c.den.d >= t) ?? data.chuDe[0]).so;
  });
  const c = data.chuDe.find(x => x.so === so) ?? data.chuDe[0];
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Xong | null>(null);
  const [text, setText] = useState(() => tre.join('\n'));
  const [openDs, setOpenDs] = useState(tre.length === 0);
  const dsInp = useRef<HTMLInputElement>(null);
  useEffect(() => setDone(null), [so]);

  const apDung = (s: string) => {
    setText(s);
    import('../../danhgia/tre').then(m => setTre(m.parseTre(s)));
  };
  async function layTuFile(f: File) {
    setErr('');
    try {
      const { readDanhSach } = await import('../../danhgia/tre');
      const ds = await readDanhSach(await readBuf(f));
      if (tre.length && ds.join('\n') !== tre.join('\n') && !window.confirm(`Thay danh sách ${tre.length} cháu đang có bằng ${ds.length} cháu trong “${f.name}”?`)) return;
      apDung(ds.join('\n'));
    } catch (e) { setErr((e as Error).message); }
  }
  async function tai() {
    setErr(''); setBusy(true);
    try {
      const m = await import('../../danhgia/cuoi-cd');
      const buf = asBuf(await m.buildCuoiCd(data, c.so, tre));
      const f = await luuTaiLieu(m.tenFileCuoiCd(c), buf, 'danh-gia').catch(() => null);
      setDone({ ...download(buf, m.tenFileCuoiCd(c)), id: f?.id });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="khoi" aria-labelledby="dg1">
      <h2 id="dg1">Bảng cuối chủ đề</h2>
      <label className="field">
        <span>Chủ đề</span>
        <select value={c.so} onChange={e => setSo(+e.target.value)}>
          {data.chuDe.map(x => <option key={x.so} value={x.so}>Chủ đề {x.so}: {x.ten}, tuần {x.tuanTu} đến {x.tuanDen} ({fmtNgay(x.tu)} đến {fmtNgay(x.den)})</option>)}
        </select>
      </label>
      <details className="dg-nd">
        <summary>{c.nd.length} nội dung đánh giá: {c.nd.map(n => `ND${n}`).join(', ')}</summary>
        <ol>
          {c.nd.map(n => (
            <li key={n}><b>ND{n}</b> <span className="note">{data.nd[n]?.linhVuc ? LINH_VUC_TEN[data.nd[n].linhVuc!] : ''}</span><br />{data.nd[n]?.ten || <em className="err">Không có trong file Chuẩn</em>}</li>
          ))}
        </ol>
      </details>

      <details className="dg-ds" open={openDs} onToggle={e => setOpenDs((e.target as HTMLDetailsElement).open)}>
        <summary>{tre.length ? <>Danh sách trẻ: <b>{tre.length} cháu</b></> : <b className="t-xem">Chưa có danh sách trẻ</b>} <span className="note">bấm để sửa</span></summary>
        <label className="field">
          <span>Mỗi dòng một cháu, đúng thứ tự trong bảng</span>
          <textarea rows={10} value={text} onChange={e => apDung(e.target.value)} placeholder={'Nguyễn Văn A\nTrần Thị B\n…'} />
        </label>
        <div className="dg-row">
          <button className="btn nho" onClick={() => dsInp.current?.click()}>Lấy từ file danh sách lớp (.xlsx)</button>
          <input ref={dsInp} type="file" accept=".xlsx" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void layTuFile(f); }} />
        </div>
        <p className="note">Chỉ lấy cột họ tên, lưu trong trình duyệt của máy này. Cháu nào thiếu trong file thì cô gõ thêm vào đúng chỗ.</p>
      </details>

      <div className="fixtop">
        <p className="note">Ô đánh giá để trống, cô ghi x (đạt) hoặc 0 (chưa đạt). Có sẵn công thức Đạt, Chưa đạt, Tổng số, Tỉ lệ %.</p>
        <button className="btn primary" onClick={tai} disabled={busy || !tre.length}>{busy ? 'Đang tạo…' : 'Tải bảng đánh giá'}</button>
      </div>
      {!tre.length && <p className="note">Cô điền danh sách trẻ ở trên trước thì mới tải được bảng.</p>}
      {done && <DaTai d={done} />}
    </section>
  );
}

function BoSung({ tre, cfg, setCfg, setErr }: { tre: string[]; cfg: Cfg; setCfg: (c: Cfg) => void; setErr: (s: string) => void }) {
  const [kq, setKq] = useState<KetQuaCd | null>(null);
  const [ten, setTen] = useState('');
  const [thoiDiem, setThoiDiem] = useState('');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState<Xong | null>(null);
  const [cd, setCd] = useState<ReturnType<typeof import('../../danhgia/bo-sung').chuaDat> | null>(null);

  async function doc(f: File) {
    setErr(''); setBusy('doc'); setDone(null);
    try {
      const m = await import('../../danhgia/bo-sung');
      const raw = await readBuf(f);
      let k = await m.readKetQua(raw);
      vaoKho(luuNeuMoi(f.name, raw, 'tai-len'));
      if (tre.length) k = m.doiTenDu(k, tre);
      setKq(k); setTen(f.name); setCd(m.chuaDat(k)); setThoiDiem(m.thoiDiemMacDinh(k));
    } catch (e) { setKq(null); setCd(null); setErr((e as Error).message); } finally { setBusy(''); }
  }
  async function tai() {
    if (!kq) return;
    setErr(''); setBusy('tai');
    try {
      const m = await import('../../danhgia/bo-sung');
      const buf = asBuf(await m.buildBoSung(kq, { ...cfg, thoiDiem }));
      const f = await luuTaiLieu(m.tenFileBoSung(kq), buf, 'danh-gia').catch(() => null);
      setDone({ ...download(buf, m.tenFileBoSung(kq)), id: f?.id });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  }
  const set = (k: keyof Cfg) => (e: React.ChangeEvent<HTMLInputElement>) => setCfg({ ...cfg, [k]: e.target.value });
  const ndTen = useMemo(() => new Map(kq?.nd.map(n => [n.so, n.ten]) ?? []), [kq]);

  return (
    <section className="khoi" aria-labelledby="dg2">
      <h2 id="dg2">Bảng bổ sung cho trẻ chưa đạt</h2>
      <Drop title={kq ? 'Chọn bảng khác' : 'Chọn bảng cuối chủ đề đã đánh x / 0'} hint={kq ? `Đang dùng ${ten}. Kéo bảng khác vào đây hoặc` : 'Em tìm các cháu có ô 0. Kéo file vào đây hoặc'} busy={busy === 'doc'} onFile={doc} />
      {kq && cd && (
        <>
          <p><b>Chủ đề {kq.soCd}: {kq.tenCd}</b>, {kq.tre.length} cháu, {kq.nd.length} ND</p>
          {cd.trong > 0 && <p className="t-xem">{cd.trong} cháu chưa được đánh ô nào. Cô đánh xong rồi chọn lại file nhé.</p>}
          {cd.tre.length === 0 ? <p className="okline">Không có cháu nào chưa đạt, không cần bảng bổ sung.</p> : (
            <>
              <p>{cd.tre.length} cháu chưa đạt ở {cd.nd.length} nội dung:</p>
              <ul className="dg-cd">
                {cd.tre.map(t => (
                  <li key={t.ten}><b>{t.ten}</b>: {Object.entries(t.kq).filter(([, v]) => v === '0').map(([n]) => <span key={n} title={ndTen.get(+n)}>ND{n} </span>)}</li>
                ))}
              </ul>
              <div className="dg-grid">
                <label className="field"><span>Thời điểm ĐG</span><input type="text" value={thoiDiem} onChange={e => setThoiDiem(e.target.value)} /></label>
                <label className="field"><span>Lớp (ghi sau tên chủ đề)</span><input type="text" value={cfg.lop} onChange={set('lop')} /></label>
                <label className="field"><span>Người thực hiện</span><input type="text" value={cfg.nguoiThucHien} onChange={set('nguoiThucHien')} /></label>
                <label className="field"><span>Phó hiệu trưởng</span><input type="text" value={cfg.phoHieuTruong} onChange={set('phoHieuTruong')} /></label>
              </div>
              <div className="fixtop">
                <p className="note">Ô ND chưa đạt ghi sẵn 0. Đánh lại đạt thì cô sửa thành x, cột Kết quả tự tính.</p>
                <button className="btn primary" onClick={tai} disabled={busy === 'tai'}>{busy === 'tai' ? 'Đang tạo…' : 'Tải bảng bổ sung'}</button>
              </div>
              {done && <DaTai d={done} />}
            </>
          )}
        </>
      )}
    </section>
  );
}
