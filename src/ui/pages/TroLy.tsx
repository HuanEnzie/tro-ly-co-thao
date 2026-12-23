import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { nhanCongCu } from '../../agent/tools';
import { ChatContent, layTaiLieu, onKhoChange, taiVeId } from '../../kho/db';
import { dongMoi, useChat, type Kem } from '../chat';
import FileIcon, { kieuTuTen } from '../FileIcon';
import { Icon } from '../Icons';
import { kieuCuon } from '../lop';
import Md, { boMa } from '../Md';
import { href, moFile, ROUTES, useMedia, useXem, type RouteId } from '../router';
import { useSession } from '../session';
import Tuan from './Tuan';

// ---------------------------------------------------------------- dựng danh sách tin từ hội thoại
type Buoc = { name: string; args: Record<string, unknown>; kq?: Record<string, unknown> };
type Tin =
  | { kind: 'co'; text: string; files: Kem[]; trich: { ten: string; id: string; chu: string }[] }
  | { kind: 'em'; text: string }
  | { kind: 'buoc'; buoc: Buoc[] };

const DINH_KEM = /^\[Đính kèm: (.+?) \(id: ([a-z0-9]+)\)\]$/;
const TRICH = /\[Đoạn chọn trong “(.+?)” \(id: ([a-z0-9]+)\)\]\n"([\s\S]*?)"\n\[Hết đoạn chọn\]\n?/g;

export function dungTin(contents: ChatContent[]): Tin[] {
  const out: Tin[] = [];
  for (let k = 0; k < contents.length; k++) {
    const c = contents[k];
    if (c.role === 'user') {
      let text = c.parts.map(p => p.text ?? '').join('').trim();
      if (!text) continue; // lượt kết quả công cụ: đã gắn vào bước của lượt trước
      const files: Kem[] = [], trich: { ten: string; id: string; chu: string }[] = [];
      text = text.replace(TRICH, (_, ten: string, id: string, chu: string) => { trich.push({ ten, id, chu }); return ''; });
      const lines = text.split('\n').filter(l => { const m = l.match(DINH_KEM); if (m) files.push({ ten: m[1], id: m[2] }); return !m; });
      out.push({ kind: 'co', text: lines.join('\n').trim(), files, trich });
      continue;
    }
    const kq = contents[k + 1]?.role === 'user' ? contents[k + 1].parts.filter(p => p.functionResponse).map(p => p.functionResponse!.response) : [];
    let j = 0;
    for (const p of c.parts) {
      const last = out[out.length - 1];
      if (p.functionCall) {
        const b: Buoc = { name: p.functionCall.name, args: p.functionCall.args ?? {}, kq: kq[j++] };
        if (last?.kind === 'buoc') last.buoc.push(b); else out.push({ kind: 'buoc', buoc: [b] });
      } else if (p.text?.trim() && !p.thought) {
        if (last?.kind === 'em') last.text += p.text; else out.push({ kind: 'em', text: p.text });
      }
    }
  }
  return out;
}

/** một câu kết quả của bước, viết cho cô đọc */
function tomKq(b: Buoc): string {
  const k = b.kq;
  if (!k) return '';
  if ('loi' in k) return String(k.loi);
  const so = (x: unknown) => (Array.isArray(x) ? x.length : 0);
  const f = (k.file as { ten?: string } | undefined)?.ten;
  if (b.name === 'tim_tai_lieu') return so(k.ket_qua) ? `Thấy ${so(k.ket_qua)} tài liệu` : 'Không thấy tài liệu nào';
  if (b.name === 'doc_tai_lieu') return String(k.ten ?? '');
  if (b.name === 'soat_giao_an') { const l = k.so_loi as { nang: number; can_xem: number; chinh_ta: number }; return `${k.ten}: ${l.nang} lỗi nặng, ${l.can_xem} chỗ cần xem, ${l.chinh_ta} lỗi chính tả`; }
  if (b.name === 'sua_giao_an') return `Đã sửa ${k.da_sua} chỗ, lưu thành “${f}”`;
  if (b.name === 'sua_noi_dung') return `Đã sửa ${(k.da_sua as { so_cho: number }[]).reduce((n, x) => n + x.so_cho, 0)} chỗ, lưu thành “${f}”${so(k.khong_sua) ? `, còn ${so(k.khong_sua)} chỗ chưa sửa được` : ''}`;
  if (f) return `Đã lưu “${f}”`;
  if (b.name === 'tra_ke_hoach_nam' || b.name === 'tra_chuong_trinh') { const c = k.chu_de as { ten?: string } | string | undefined; return typeof c === 'string' ? c : c?.ten ?? ''; }
  return '';
}

function FileCard({ f, tim }: { f: Kem; tim?: string }) {
  const [con, setCon] = useState(true);
  const xem = useXem();
  useEffect(() => { const nap = () => void layTaiLieu(f.id).then(t => setCon(!!t)).catch(() => undefined); nap(); return onKhoChange(nap); }, [f.id]);
  return (
    <div className={`the ${xem === f.id ? 'dang-mo' : ''}`}>
      <button className="the-mo" disabled={!con} onClick={() => moFile(f.id, { tim })}>
        <FileIcon loai={kieuTuTen(f.ten)} size={36} />
        <span><b>{f.ten}</b><span>{!con ? 'Đã xoá khỏi Tài liệu' : xem === f.id ? 'Đang mở' : 'Bấm để xem và sửa'}</span></span>
      </button>
      {con && <button className="nut-o" onClick={() => void taiVeId(f.id)} aria-label={`Tải về ${f.ten}`} title="Tải về"><Icon id="taive" /></button>}
    </div>
  );
}

function BuocView({ buoc, dangChay }: { buoc: Buoc[]; dangChay: boolean }) {
  const files = buoc.flatMap(b => {
    const f = b.kq?.file as Kem | undefined;
    if (!f?.id) return [];
    const s = b.name === 'sua_noi_dung' ? (b.args.sua as { tim?: string; thay?: string }[] | undefined)?.[0] : undefined;
    return [{ f, tim: s ? dongMoi(s) : undefined }];
  });
  // chỉ dựng link từ id trang đã biết (công cụ mo_trang), không dùng link do AI viết
  const trangs = buoc.map(b => b.kq?.trang as { id: RouteId } | undefined).filter((t): t is { id: RouteId } => !!t && ROUTES.some(r => r.id === t.id));
  const loi = buoc.filter(b => b.kq && 'loi' in b.kq).length;
  const chua = buoc.some(b => !b.kq);
  return (
    <div className="buoc">
      <details open={dangChay && chua}>
        <summary>{chua && dangChay ? 'Đang làm' : `Đã làm ${buoc.length} bước`}{loi ? `, ${loi} bước chưa được` : ''}</summary>
        <ol>
          {buoc.map((b, i) => {
            const hong = !!b.kq && 'loi' in b.kq, tom = tomKq(b);
            return <li key={i} className={!b.kq ? 'dang' : hong ? 'hong' : 'xong'}>{nhanCongCu(b.name, b.args)}{tom && <span>{tom}</span>}</li>;
          })}
        </ol>
      </details>
      {files.map(x => <FileCard key={x.f.id} f={x.f} tim={x.tim} />)}
      {[...new Set(trangs.map(t => t.id))].map(id => <a key={id} className="btn" href={href(id)}>Mở trang {ROUTES.find(r => r.id === id)!.label}</a>)}
    </div>
  );
}

function Chep({ text }: { text: string }) {
  const [xong, setXong] = useState(false);
  const chep = () => { void navigator.clipboard?.writeText(text.replace(/\*\*|__|^#+\s/gm, '')).then(() => { setXong(true); setTimeout(() => setXong(false), 1600); }); };
  return <button className="chep" onClick={chep}><Icon id={xong ? 'xong' : 'chep'} size={16} />{xong ? 'Đã chép' : 'Chép'}</button>;
}

// ---------------------------------------------------------------- ô nhập
function Nhap({ dau }: { dau: boolean }) {
  const c = useChat();
  const { passcode, setPasscode } = useSession();
  const ta = useRef<HTMLTextAreaElement>(null), inp = useRef<HTMLInputElement>(null);
  const [ma, setMa] = useState('');
  const vuaDung = useRef(0); // bấm đúp Dừng: lần hai rơi vào nút Gửi, không được gửi luôn
  const [tiep, setTiep] = useState(false);
  // nhập mã xong thì làm luôn việc đang chờ mã
  useEffect(() => {
    if (!tiep || !passcode) return;
    setTiep(false);
    if (c.cur.contents[c.cur.contents.length - 1]?.role === 'user') c.lamTiep(); else c.gui();
  }, [tiep, passcode, c]);
  const chuot = useMedia('(pointer: fine)');
  useLayoutEffect(() => { const t = ta.current; if (t) { t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight, 200)}px`; } }, [c.nhap]);
  useEffect(() => {
    if (!c.focus) return;
    ta.current?.focus();
    const h = window.setTimeout(() => ta.current?.focus(), 200); // điện thoại: khung file che ở trên vừa đóng xong mới nhận được con trỏ
    return () => window.clearTimeout(h);
  }, [c.focus]);
  const canMa = c.canMa || (!!c.st?.passcode && !passcode);
  const co = !!c.nhap.trim() || c.kem.length > 0;
  return (
    <div className="nhap-khung">
      {c.err && <div className="bao" role="alert"><span>{c.err}</span>{!c.busy && c.cur.contents[c.cur.contents.length - 1]?.role === 'user' && !canMa && <button className="btn nho" onClick={c.lamTiep}><Icon id="lai" size={16} />Thử lại</button>}<button className="nut-o" onClick={() => c.setErr('')} aria-label="Đóng thông báo"><Icon id="dong" size={18} /></button></div>}
      {canMa && (
        <form className="ma" onSubmit={e => { e.preventDefault(); if (!ma.trim()) return; setPasscode(ma.trim()); setMa(''); c.setCanMa(false); c.setErr(''); ta.current?.focus(); setTiep(true); }}>
          <label htmlFor="ma-tc">Mã truy cập (nhập một lần, máy này nhớ)</label>
          <input id="ma-tc" type="password" value={ma} onChange={e => setMa(e.target.value)} autoComplete="current-password" />
          <button className="btn primary" disabled={!ma.trim()}>Lưu mã</button>
        </form>
      )}
      <form className="nhap" onSubmit={e => { e.preventDefault(); if (Date.now() - vuaDung.current > 600) c.gui(); }}>
        {(c.trich || c.kem.length > 0) && (
          <div className="nhap-kem">
            {c.trich && <blockquote><span>{c.trich.chu}</span><button type="button" className="nut-o" onClick={() => c.setTrich(null)} aria-label="Bỏ đoạn chọn"><Icon id="dong" size={18} /></button></blockquote>}
            {c.kem.map(f => <span key={f.id} className="kem"><FileIcon loai={kieuTuTen(f.ten)} size={20} /><span>{f.ten}</span><button type="button" onClick={() => c.boKem(f.id)} aria-label={`Bỏ ${f.ten}`}><Icon id="dong" size={16} /></button></span>)}
          </div>
        )}
        <div className="nhap-hang">
          <button type="button" className="nut-o" onClick={() => inp.current?.click()} aria-label="Đính kèm file" title="Đính kèm file Word, Excel, PDF"><Icon id="kem" /></button>
          <textarea ref={ta} rows={1} value={c.nhap} lang="vi" enterKeyHint={chuot ? 'send' : 'enter'} aria-label="Nhắn cho trợ lý"
            placeholder={c.trich ? 'Sửa đoạn này thế nào ạ?' : c.busy ? 'Nhắn thêm việc tiếp theo' : dau ? 'Cô cần em làm gì ạ?' : 'Nhắn tiếp cho em'}
            onChange={e => c.setNhap(e.target.value)}
            onPaste={e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); void c.dinhKem(f); } }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && chuot) { e.preventDefault(); c.gui(); } }} />
          {c.busy && !co
            ? <button key="dung" type="button" className="nut-gui dung" onClick={() => { vuaDung.current = Date.now(); c.dung(); }} aria-label="Dừng"><Icon id="dung" /></button>
            : <button key="gui" className="nut-gui" disabled={!co} aria-label="Gửi"><Icon id="gui" /></button>}
        </div>
        <input ref={inp} type="file" accept=".docx,.xlsx,.pdf,.doc,.xls" multiple hidden onChange={e => { void c.dinhKem(e.target.files); e.target.value = ''; }} />
      </form>
      {c.st === null && !c.err && <p className="note giua">Chưa nối được máy chủ trợ lý. Các công cụ soát, đánh giá vẫn dùng được.</p>}
      {c.st && !c.st.ready && <p className="note giua">Máy chủ chưa cài khóa AI nên em chưa trả lời được.</p>}
      {c.st?.ready && c.st.limit - c.st.used <= 40 && <p className="note giua">Hôm nay còn {Math.max(0, c.st.limit - c.st.used)} lượt nhờ em.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- trang
export default function TroLy() {
  const c = useChat();
  const tin = useMemo(() => dungTin(c.cur.contents), [c.cur.contents]);
  const cuon = useRef<HTMLDivElement>(null);
  const bam = useRef(true); // đang ở cuối thì cuộn theo; cô kéo lên đọc thì để yên
  const [xa, setXa] = useState(false);
  const [over, setOver] = useState(false);
  const xuong = (muot = false) => { const e = cuon.current; e?.scrollTo({ top: e.scrollHeight, behavior: muot ? kieuCuon() : 'auto' }); };
  useLayoutEffect(() => { bam.current = true; if (tin.length) xuong(); else cuon.current?.scrollTo(0, 0); setXa(false); }, [c.cur.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (tin.length && bam.current) xuong(); }, [tin, c.viet, c.status, c.cho, c.busy]);
  // khung hẹp lại (mở file bên cạnh, bàn phím hiện, ô nhập cao lên) thì vẫn đứng ở tin cuối
  const coTin = useRef(false);
  coTin.current = tin.length > 0;
  useEffect(() => {
    const e = cuon.current;
    if (!e) return;
    const ro = new ResizeObserver(() => { if (coTin.current && bam.current) e.scrollTop = e.scrollHeight; });
    ro.observe(e);
    return () => ro.disconnect();
  }, []);
  const onScroll = () => { const e = cuon.current!; const cach = e.scrollHeight - e.scrollTop - e.clientHeight; bam.current = cach < 80; setXa(cach > 400 && tin.length > 0); };
  const dau = !tin.length && !c.busy;
  const doDang = !c.busy && !c.err && tin.length > 0 && c.cur.contents[c.cur.contents.length - 1]?.role === 'user';

  return (
    <div className={`tl ${dau ? 'dau' : ''} ${over ? 'over' : ''}`}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); void c.dinhKem(e.dataTransfer.files); }}>
      <div className="tl-cuon" ref={cuon} onScroll={onScroll}>
        {dau ? <Tuan /> : (
          <div className="tl-tin" aria-live="polite" aria-busy={c.busy}>
            {tin.map((t, i) => t.kind === 'co' ? (
              <div key={i} className="co">
                {t.trich.map((x, k) => <blockquote key={k}>{x.chu}</blockquote>)}
                {t.text && <p>{t.text}</p>}
                {t.files.map(f => <button key={f.id} className="kem" onClick={() => moFile(f.id)}><FileIcon loai={kieuTuTen(f.ten)} size={20} /><span>{f.ten}</span></button>)}
              </div>
            ) : t.kind === 'em' ? (
              <div key={i} className="em"><Md text={boMa(t.text)} />{!(c.busy && i === tin.length - 1) && <Chep text={boMa(t.text)} />}</div>
            ) : <BuocView key={i} buoc={t.buoc} dangChay={c.busy && i === tin.length - 1} />)}
            {c.viet && <div className="em dang-viet"><Md text={boMa(c.viet)} /></div>}
            {c.busy && !c.viet && <p className="dang-nghi" role="status"><i aria-hidden="true" />{c.status || 'Đang nghĩ…'}</p>}
            {c.cho && <div className="co cho"><p>{c.cho.text || c.cho.kem.map(k => k.ten).join(', ')}</p><span>Em làm ngay sau việc này. <button onClick={c.boCho}>Bỏ tin này</button></span></div>}
            {doDang && <div className="bao"><span>Việc này đang dở.</span><button className="btn nho" onClick={c.lamTiep}><Icon id="lai" size={16} />Làm tiếp</button></div>}
          </div>
        )}
      </div>
      {xa && <button className="ve-cuoi" onClick={() => xuong(true)} aria-label="Xuống tin mới nhất"><Icon id="gui" /></button>}
      <Nhap dau={dau} />
      {over && <div className="tha" aria-hidden="true">Thả file vào đây</div>}
    </div>
  );
}
