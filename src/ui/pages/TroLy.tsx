import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SaiMa, trangThai, type ChatStatus } from '../../agent/api';
import { chayTroLy } from '../../agent/run';
import { nhanCongCu } from '../../agent/tools';
import { ChatContent, CuocTroChuyen, dsChat, layTaiLieu, luuChat, luuTaiLieu, newId, taiVeId, xoaChat } from '../../kho/db';
import { go, href, ROUTES, type RouteId } from '../router';
import { useSession } from '../session';
import Md from '../Md';
import FileIcon, { kieuTuTen } from '../FileIcon';

export const AVATAR = `${import.meta.env.BASE_URL}img/tro-ly-avatar.webp`;
export const AVATAR_NHO = `${import.meta.env.BASE_URL}img/tro-ly-avatar-96.webp`;

const DINH_KEM = /^\[Đính kèm: (.+?) \(id: ([a-z0-9]+)\)\]$/;

// ---------------------------------------------------------------- dựng danh sách tin từ hội thoại
type Buoc = { name: string; args: Record<string, unknown>; kq?: Record<string, unknown> };
type Tin =
  | { kind: 'co'; text: string; files: { ten: string; id: string }[] }
  | { kind: 'em'; text: string }
  | { kind: 'buoc'; buoc: Buoc[] };

function dungTin(contents: ChatContent[]): Tin[] {
  const out: Tin[] = [];
  for (let k = 0; k < contents.length; k++) {
    const c = contents[k];
    if (c.role === 'user') {
      const text = c.parts.map(p => p.text ?? '').join('').trim();
      if (!text) continue; // lượt kết quả công cụ: đã gắn vào bước của lượt model trước
      const files: { ten: string; id: string }[] = [];
      const lines = text.split('\n').filter(l => { const m = l.match(DINH_KEM); if (m) files.push({ ten: m[1], id: m[2] }); return !m; });
      out.push({ kind: 'co', text: lines.join('\n').trim(), files });
      continue;
    }
    const kq = contents[k + 1]?.role === 'user' ? contents[k + 1].parts.filter(p => p.functionResponse).map(p => p.functionResponse!.response) : [];
    let j = 0;
    for (const p of c.parts) {
      if (p.functionCall) {
        const b: Buoc = { name: p.functionCall.name, args: p.functionCall.args ?? {}, kq: kq[j++] };
        const last = out[out.length - 1];
        if (last?.kind === 'buoc') last.buoc.push(b); else out.push({ kind: 'buoc', buoc: [b] });
      } else if (p.text?.trim() && !p.thought) {
        const last = out[out.length - 1];
        if (last?.kind === 'em') last.text += `\n${p.text}`; else out.push({ kind: 'em', text: p.text });
      }
    }
  }
  return out;
}

function FileCard({ f }: { f: { id: string; ten: string } }) {
  const { addBuffer } = useSession();
  const [con, setCon] = useState(true);
  useEffect(() => { layTaiLieu(f.id).then(t => setCon(!!t)); }, [f.id]);
  const soat = async () => { const t = await layTaiLieu(f.id); if (t) { await addBuffer(t.ten, t.data); go('soat'); } };
  return (
    <div className="tl-file">
      <FileIcon loai={kieuTuTen(f.ten)} />
      <span className="tl-fname">{f.ten}{!con && <em className="note"> (đã xoá khỏi kho)</em>}</span>
      {con && <span className="tl-fbtn">
        <button className="btn sm primary" onClick={() => taiVeId(f.id)}>Tải về</button>
        {/\.docx$/i.test(f.ten) && <button className="btn sm" onClick={soat}>Soát</button>}
      </span>}
    </div>
  );
}

function BuocView({ buoc, dangChay }: { buoc: Buoc[]; dangChay: boolean }) {
  const files = buoc.map(b => b.kq?.file).filter((f): f is { id: string; ten: string } => !!f && typeof f === 'object' && 'id' in f);
  // chỉ dựng link từ id trang đã biết (engine mo_trang), không dùng link do AI viết
  const trangs = buoc.map(b => b.kq?.trang).filter((t): t is { id: RouteId; ten: string } => !!t && typeof t === 'object' && ROUTES.some(r => r.id === (t as { id: string }).id));
  return (
    <div className="tl-steps">
      <details>
        <summary>
          {buoc.map((b, i) => {
            const loi = b.kq && 'loi' in b.kq;
            return <span key={i} className={`tl-step ${!b.kq ? 'run' : loi ? 'bad' : 'ok'}`}>{!b.kq ? (dangChay ? '◌' : '·') : loi ? '!' : '✓'} {nhanCongCu(b.name, b.args)}</span>;
          })}
        </summary>
        <div className="tl-detail">
          {buoc.map((b, i) => (
            <div key={i}>
              <b>{nhanCongCu(b.name, b.args)}</b>
              {b.kq && 'loi' in b.kq ? <p className="err">{String(b.kq.loi)}</p> : b.kq ? <pre>{JSON.stringify(b.kq, (k, v) => (k === 'noi_dung' && typeof v === 'string' && v.length > 400 ? `${v.slice(0, 400)}… (${v.length} ký tự)` : v), 1)}</pre> : <p className="note">Đang chạy…</p>}
            </div>
          ))}
        </div>
      </details>
      {files.map(f => <FileCard key={f.id} f={f} />)}
      {trangs.map(t => <a key={t.id} className="btn tl-go" href={href(t.id)}>→ Mở trang {t.ten}</a>)}
    </div>
  );
}

// ---------------------------------------------------------------- trang
const goiY = (tuan: number | null) => [
  tuan ? `Soạn kế hoạch ngày tuần ${tuan}` : 'Soạn kế hoạch ngày tuần này',
  'Chủ đề đang học có những đề tài và ND đánh giá nào?',
  'Tạo bảng đánh giá cuối chủ đề đang học',
  'Soạn Chương trình học chủ đề tiếp theo',
  'Soạn KH giáo dục chủ đề tiếp theo',
  'Soát giáo án mới nhất trong kho',
  'Viết thông báo họp phụ huynh đầu chủ đề',
];

/** “#/tro-ly?q=…&id=…” từ trang khác: điền sẵn câu hỏi và file đính kèm */
function docHash(): { q: string; id: string } {
  const qs = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  return { q: qs.get('q') ?? '', id: qs.get('id') ?? '' };
}

export default function TroLy() {
  const { program, week, passcode, setPasscode } = useSession();
  const [chats, setChats] = useState<CuocTroChuyen[]>([]);
  const [cur, setCur] = useState<CuocTroChuyen>(() => ({ id: newId(), tieuDe: '', ngay: Date.now(), contents: [] }));
  const [input, setInput] = useState('');
  const [kem, setKem] = useState<{ ten: string; id: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [st, setSt] = useState<ChatStatus | null | undefined>(undefined);
  const [askPass, setAskPass] = useState(false);
  const [passIn, setPassIn] = useState('');
  const [showList, setShowList] = useState(false);
  const stop = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const napDs = useCallback(() => dsChat().then(setChats).catch(() => setChats([])), []);
  useEffect(() => { void napDs(); trangThai().then(setSt); }, [napDs]);
  useEffect(() => {
    const { q, id } = docHash();
    if (q) setInput(q);
    if (id) layTaiLieu(id).then(t => t && setKem([{ ten: t.ten, id: t.id }]));
    if (q || id) history.replaceState(null, '', href('tro-ly'));
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [cur.contents.length, status]);

  const tin = useMemo(() => dungTin(cur.contents), [cur.contents]);
  const canPass = st?.passcode && !passcode;

  async function gui(text0?: string) {
    const text = (text0 ?? input).trim();
    if ((!text && !kem.length) || busy) return;
    if (canPass) { setAskPass(true); return; }
    setErr('');
    const msg = [text, ...kem.map(f => `[Đính kèm: ${f.ten} (id: ${f.id})]`)].filter(Boolean).join('\n');
    const before = cur.contents;
    const start: ChatContent[] = [...before, { role: 'user', parts: [{ text: msg }] }];
    const base: CuocTroChuyen = { ...cur, tieuDe: cur.tieuDe || (text || kem[0]?.ten || 'Trò chuyện').slice(0, 60), ngay: Date.now(), contents: start };
    setCur(base); setInput(''); setKem([]); setBusy(true); stop.current = false;
    let last = start;
    try {
      last = await chayTroLy(start, { program, passcode }, {
        onUpdate: c => { last = c; setCur(x => ({ ...x, contents: c })); },
        onStatus: setStatus,
        onQuota: (used, limit) => setSt(s => (s ? { ...s, used, limit } : s)),
        stopped: () => stop.current,
      });
    } catch (e) {
      if (e instanceof SaiMa) { setPasscode(''); setAskPass(true); }
      setErr((e as Error).message);
      // bỏ lượt hỏi chưa có trả lời để lần gửi lại hợp lệ; giữ chữ trong ô nhập
      if (last.length === start.length) { last = before; setInput(text); setKem(kem); }
      else if (last[last.length - 1].role === 'user') last = [...last, { role: 'model', parts: [{ text: '(Lỗi giữa chừng, em dừng ở đây.)' }] }];
      setCur(x => ({ ...x, contents: last }));
    } finally {
      setBusy(false); setStatus('');
      if (last.length > before.length) { await luuChat({ ...base, contents: last }).catch(() => undefined); void napDs(); }
    }
  }

  async function dinhKem(files: FileList | null) {
    for (const f of [...(files ?? [])]) {
      if (!/\.(docx|xlsx|pdf)$/i.test(f.name)) { setErr(`Chỉ nhận file Word (.docx), Excel (.xlsx), PDF: ${f.name}`); continue; }
      try { const t = await luuTaiLieu(f.name, await f.arrayBuffer(), 'tai-len'); setKem(k => [...k, { ten: t.ten, id: t.id }]); }
      catch (e) { setErr((e as Error).message); }
    }
  }

  const moi = () => { if (busy) return; setCur({ id: newId(), tieuDe: '', ngay: Date.now(), contents: [] }); setErr(''); setShowList(false); setTimeout(() => taRef.current?.focus(), 0); };
  const mo = (c: CuocTroChuyen) => { if (busy) return; setCur(c); setErr(''); setShowList(false); };
  const xoa = async (c: CuocTroChuyen) => {
    if (!confirm(`Xoá cuộc trò chuyện “${c.tieuDe}”? (File đã tạo vẫn còn trong kho Tài liệu.)`)) return;
    await xoaChat(c.id); if (c.id === cur.id) moi(); void napDs();
  };

  return (
    <div className="tl">
      <aside className={`tl-side ${showList ? 'open' : ''}`} aria-label="Các cuộc trò chuyện">
        <button className="btn primary tl-new" onClick={moi} disabled={busy}>+ Trò chuyện mới</button>
        <ul>
          {chats.map(c => (
            <li key={c.id} className={c.id === cur.id ? 'on' : ''}>
              <button className="tl-ci" onClick={() => mo(c)}><span>{c.tieuDe || 'Trò chuyện'}</span><em>{new Date(c.ngay).toLocaleDateString('vi-VN')}</em></button>
              <button className="tl-x" aria-label={`Xoá ${c.tieuDe}`} onClick={() => xoa(c)}>×</button>
            </li>
          ))}
          {!chats.length && <li className="note">Chưa có cuộc trò chuyện nào.</li>}
        </ul>
        <a className="tl-kho" href={href('thu-vien')}>Kho tài liệu →</a>
      </aside>
      {showList && <button className="scrim tl-scrim" aria-label="Đóng danh sách" onClick={() => setShowList(false)} />}

      <section className="tl-main">
        <header className="tl-head">
          <button className="btn sm ghost tl-listbtn" onClick={() => setShowList(true)} aria-label="Các cuộc trò chuyện">☰</button>
          <h1>{cur.tieuDe || 'Trợ lý AI'}</h1>
          {st && <span className="note tl-quota" title="Số lượt AI hôm nay">{st.used}/{st.limit} lượt</span>}
          {cur.contents.length > 0 && <button className="btn sm" onClick={moi} disabled={busy}>Mới</button>}
        </header>

        <div className="tl-thread" aria-live="polite">
          {!tin.length && (
            <div className="tl-hello">
              <div className="tl-hero"><span className="tl-halo" aria-hidden="true" /><img src={AVATAR} alt="Trợ lý AI của lớp 5T1" width={132} height={132} /><span className="spark s1" aria-hidden="true">✦</span><span className="spark s2" aria-hidden="true">♥</span><span className="spark s3" aria-hidden="true">✧</span></div>
              <h2>Cô cần em giúp gì ạ?</h2>
              <p className="note">Em soạn kế hoạch ngày / tuần, viết văn bản, làm bảng đánh giá trẻ, tra kế hoạch năm và tìm tài liệu cô đã lưu. File em tạo nằm trong <a href={href('thu-vien')}>Kho tài liệu</a>, không ghi đè file của cô.</p>
              <div className="tl-sugg">
                {goiY(week).map(s => <button key={s} className="tl-chip" onClick={() => gui(s)} disabled={busy}>{s}</button>)}
              </div>
              {st === null && <p className="err">Chưa kết nối được máy chủ trợ lý.</p>}
              {st && !st.ready && <p className="err">Máy chủ chưa cài key Gemini.</p>}
            </div>
          )}
          {tin.map((t, i) => t.kind === 'co' ? (
            <div key={i} className="tl-msg co">
              {t.text && <div className="tl-bub">{t.text}</div>}
              {t.files.map(f => <span key={f.id} className="tl-att"><FileIcon loai={kieuTuTen(f.ten)} size={20} />{f.ten}</span>)}
            </div>
          ) : t.kind === 'em' ? (
            <div key={i} className="tl-msg em"><img className="tl-av" src={AVATAR_NHO} alt="" /><Md text={t.text} /></div>
          ) : (
            <BuocView key={i} buoc={t.buoc} dangChay={busy} />
          ))}
          {busy && <div className="tl-status"><img className="tl-av bob" src={AVATAR_NHO} alt="" /><span className="tl-typing" aria-hidden="true"><i /><i /><i /></span>{status || 'Đang nghĩ…'}</div>}
          {err && <p className="err" role="alert">{err}</p>}
          <div ref={endRef} />
        </div>

        {(askPass || canPass) && (
          <form className="tl-pass" onSubmit={e => { e.preventDefault(); if (passIn.trim()) { setPasscode(passIn.trim()); setAskPass(false); setErr(''); } }}>
            <label><span>Mã truy cập trợ lý</span><input type="password" value={passIn} onChange={e => setPassIn(e.target.value)} autoComplete="current-password" placeholder="Nhập mã một lần, máy nhớ" /></label>
            <button className="btn primary sm">Lưu mã</button>
          </form>
        )}

        <form className="tl-comp" onSubmit={e => { e.preventDefault(); void gui(); }}>
          {kem.length > 0 && (
            <div className="tl-kem">{kem.map(f => <span key={f.id} className="tl-att"><FileIcon loai={kieuTuTen(f.ten)} size={20} />{f.ten}<button type="button" aria-label={`Bỏ ${f.ten}`} onClick={() => setKem(k => k.filter(x => x.id !== f.id))}>×</button></span>)}</div>
          )}
          <div className="tl-row">
            <button type="button" className="tl-ico" onClick={() => fileRef.current?.click()} aria-label="Đính kèm file" title="Đính kèm file (Word, Excel, PDF)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5 12.5 20a5 5 0 0 1-7-7L14 4.5a3.5 3.5 0 0 1 5 5L10.5 18a2 2 0 0 1-3-3L15 7.5" /></svg>
            </button>
            <textarea ref={taRef} rows={1} value={input} placeholder="Nhắn cho trợ lý… (Enter để gửi, Shift+Enter xuống dòng)"
              onChange={e => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`; }}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void gui(); } }} />
            {busy
              ? <button type="button" className="btn sm" onClick={() => { stop.current = true; setStatus('Đang dừng…'); }}>Dừng</button>
              : <button className="btn primary sm" disabled={!input.trim() && !kem.length}>Gửi</button>}
          </div>
          <input ref={fileRef} type="file" accept=".docx,.xlsx,.pdf" multiple hidden onChange={e => { void dinhKem(e.target.files); e.target.value = ''; }} />
        </form>
      </section>
    </div>
  );
}
