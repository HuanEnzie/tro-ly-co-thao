/**
 * Hội thoại với trợ lý, giữ ở cấp ứng dụng: đổi trang, mở file khác thì trợ lý vẫn làm tiếp.
 * Mỗi bước đều ghi xuống máy, nên tải lại trang giữa chừng vẫn làm tiếp được.
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SaiMa, trangThai, type ChatStatus } from '../agent/api';
import { chayTroLy } from '../agent/run';
import { ChatContent, CuocTroChuyen, dsChat, layTaiLieu, luuChat, luuTaiLieu, newId, xoaChat } from '../kho/db';
import { nguCanhLich, useLich } from './lich';
import { go, moFile, RONG, thamSo } from './router';
import { useSession } from './session';

export interface Kem { ten: string; id: string }
export interface Trich { ten: string; id: string; chu: string }
export interface TinGui { text: string; kem: Kem[]; trich: Trich | null }

interface Chat {
  cur: CuocTroChuyen;
  chats: CuocTroChuyen[];
  busy: boolean;
  status: string;
  /** chữ trợ lý đang viết dở */
  viet: string;
  err: string;
  setErr: (s: string) => void;
  st: ChatStatus | null | undefined;
  /** tin cô nhắn thêm khi trợ lý đang làm: gửi ngay khi xong việc đang làm */
  cho: TinGui | null;
  boCho: () => void;
  nhap: string;
  setNhap: (s: string) => void;
  kem: Kem[];
  boKem: (id: string) => void;
  dinhKem: (f: FileList | File[] | null) => Promise<void>;
  themKem: (k: Kem) => void;
  trich: Trich | null;
  setTrich: (t: Trich | null) => void;
  /** gửi; không truyền gì = gửi ô đang nhập */
  gui: (t?: Partial<TinGui>) => void;
  /** nhờ từ trang khác: sang trang Trợ lý, mở việc mới rồi gửi */
  nho: (text: string, kem?: Kem[]) => void;
  /** chạy tiếp sau lỗi hoặc sau khi tải lại trang */
  lamTiep: () => void;
  dung: () => void;
  moi: () => void;
  mo: (id: string) => void;
  xoa: (id: string) => Promise<void>;
  canMa: boolean;
  setCanMa: (b: boolean) => void;
  /** tăng khi cần đưa con trỏ vào ô nhập */
  focus: number;
}
const Ctx = createContext<Chat | null>(null);
export const useChat = () => { const c = useContext(Ctx); if (!c) throw new Error('useChat phải nằm trong <ChatProvider>'); return c; };

const trong = (): CuocTroChuyen => ({ id: newId(), tieuDe: '', ngay: Date.now(), contents: [] });
const thanhChu = (t: TinGui) => [
  t.trich ? `[Đoạn chọn trong “${t.trich.ten}” (id: ${t.trich.id})]\n"${t.trich.chu}"\n[Hết đoạn chọn]` : '',
  t.text.trim(),
  ...t.kem.map(f => `[Đính kèm: ${f.ten} (id: ${f.id})]`),
].filter(Boolean).join('\n');

/** file mới nhất trợ lý vừa tạo trong các bước này, kèm đoạn chữ vừa sửa để cuộn tới */
function fileMoi(ds: ChatContent[]): { id: string; tim?: string } | null {
  for (let i = ds.length - 1; i >= 0; i--) for (const p of [...ds[i].parts].reverse()) {
    const f = p.functionResponse?.response?.file as { id?: string } | undefined;
    if (!f?.id) continue;
    const goi = ds[i - 1]?.parts.filter(x => x.functionCall)[ds[i].parts.indexOf(p)]?.functionCall;
    const sua = goi?.name === 'sua_noi_dung' ? (goi.args?.sua as { tim?: string; thay?: string }[] | undefined)?.[0] : undefined;
    return { id: f.id, tim: sua ? dongMoi(sua) : undefined };
  }
  return null;
}
/** dòng mới đầu tiên khác dòng cũ */
export function dongMoi(s: { tim?: string; thay?: string }): string | undefined {
  const cu = new Set(String(s.tim ?? '').split('\n').map(x => x.trim()));
  const ds = String(s.thay ?? '').split('\n').map(x => x.trim()).filter(Boolean);
  return ds.find(x => !cu.has(x)) ?? ds[0];
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { program, passcode, setPasscode } = useSession();
  const lich = useLich();
  const [cur, setCur] = useState<CuocTroChuyen>(trong);
  const [chats, setChats] = useState<CuocTroChuyen[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [viet, setViet] = useState('');
  const [err, setErr] = useState('');
  const [st, setSt] = useState<ChatStatus | null | undefined>(undefined);
  const [cho, setCho] = useState<TinGui | null>(null);
  const [nhap, setNhap] = useState(() => sessionStorage.getItem('tlct.nhap') ?? '');
  useEffect(() => { if (nhap) sessionStorage.setItem('tlct.nhap', nhap); else sessionStorage.removeItem('tlct.nhap'); }, [nhap]);
  const [kem, setKem] = useState<Kem[]>([]);
  const [trich, setTrich0] = useState<Trich | null>(null);
  const [canMa, setCanMa] = useState(false);
  const [focus, setFocus] = useState(0);
  const huy = useRef<AbortController | null>(null);
  const batDau = useRef(0);
  const moiNhat = useRef({ cur, busy, cho, program, passcode, lich, nhap, kem, trich, st });
  moiNhat.current = { cur, busy, cho, program, passcode, lich, nhap, kem, trich, st };

  const napDs = useCallback(() => { dsChat().then(setChats).catch(() => setChats([])); }, []);
  useEffect(() => { napDs(); void trangThai().then(setSt); }, [napDs]);

  // tải lại trang thì về đúng việc đang xem; mở tab mới thì về trang tuần
  useEffect(() => { const id = sessionStorage.getItem('tlct.viec'); if (id) void dsChat().then(l => { const c = l.find(x => x.id === id); if (c && !moiNhat.current.busy && !moiNhat.current.cur.contents.length) setCur(c); }).catch(() => undefined); }, []);
  useEffect(() => { if (cur.contents.length) sessionStorage.setItem('tlct.viec', cur.id); }, [cur.id, cur.contents.length]);

  // đường dẫn cũ “#/tro-ly?q=…&id=…”: điền sẵn câu hỏi và file
  useEffect(() => {
    const on = () => {
      const q = thamSo('q'), id = thamSo('id');
      if (!q && !id) return;
      if (q) setNhap(q);
      if (id) void layTaiLieu(id).then(t => { if (t) setKem(k => (k.some(x => x.id === id) ? k : [...k, { ten: t.ten, id: t.id }])); });
      history.replaceState(history.state, '', window.location.hash.split('?')[0]);
      setFocus(n => n + 1);
    };
    on();
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [busy]);

  /** đưa tin đang chờ trở lại ô nhập (việc trước lỗi hoặc cô bấm Dừng) */
  const traCho = useCallback(() => {
    const c = moiNhat.current.cho;
    if (!c) return;
    moiNhat.current.cho = null;
    setCho(null);
    setNhap(n => [c.text, n].filter(x => x.trim()).join('\n')); setKem(k => [...k, ...c.kem.filter(x => !k.some(y => y.id === x.id))]); setTrich0(t => t ?? c.trich);
  }, []);

  const chay = useCallback(async (base: CuocTroChuyen) => {
    const m = moiNhat.current;
    if (m.busy) return;
    m.busy = true; // chặn bấm hai lần trước khi React vẽ lại
    batDau.current = Date.now();
    setErr(''); setBusy(true); setCur(base);
    const ctrl = new AbortController();
    huy.current = ctrl;
    let last = base.contents;
    const ghi = (c: ChatContent[]) => {
      last = c;
      const moi = { ...base, ngay: Date.now(), contents: c };
      setCur(x => (x.id === base.id ? moi : x));
      void luuChat(moi).then(napDs).catch(() => undefined);
    };
    ghi(base.contents);
    const xem = thamSo('xem');
    const mo = xem ? await layTaiLieu(xem).catch(() => undefined) : undefined;
    const nguCanh = [nguCanhLich(m.lich), mo ? `- Cô đang mở file “${mo.ten}” (id: ${mo.id}) bên cạnh khung chat; cô nói “file này”, “chỗ này” là nói file đó.` : ''].filter(Boolean).join('\n');
    try {
      await chayTroLy(base.contents, { program: m.program, passcode: m.passcode }, {
        onUpdate: ghi, onStatus: setStatus, onText: setViet, signal: ctrl.signal, nguCanh,
        onQuota: (used, limit) => setSt(s => (s ? { ...s, used, limit } : s)),
      });
      // máy tính: mở luôn file vừa làm xong ngay bên cạnh
      const f = fileMoi(last.slice(base.contents.length));
      if (f && window.matchMedia(RONG).matches && /^#\/(tro-ly|tuan)?(\?|$)|^$/.test(window.location.hash)) moFile(f.id, { tim: f.tim });
    } catch (e) {
      if (e instanceof SaiMa) { setPasscode(''); setCanMa(true); setErr('Mã truy cập chưa đúng, cô nhập lại giúp em.'); }
      else setErr((e as Error).message);
      traCho();
    } finally {
      huy.current = null;
      moiNhat.current.busy = false;
      setBusy(false); setStatus(''); setViet('');
      setSt(s => { if (s === null) void trangThai().then(setSt); return s; });
    }
  }, [napDs, setPasscode, traCho]);

  const guiVao = useCallback((c: CuocTroChuyen, t: TinGui) => {
    const msg = thanhChu(t);
    // lượt trước lỗi khi chưa có trả lời: nối vào cùng lượt để hội thoại vẫn xen kẽ cô – em
    const cuoi = c.contents[c.contents.length - 1];
    const contents: ChatContent[] = cuoi?.role === 'user' && cuoi.parts.every(p => p.text)
      ? [...c.contents.slice(0, -1), { role: 'user', parts: [...cuoi.parts, { text: `\n${msg}` }] }]
      : [...c.contents, ...(cuoi?.role === 'user' ? [{ role: 'model' as const, parts: [{ text: 'Em bị ngắt ở đây.' }] }] : []), { role: 'user', parts: [{ text: msg }] }];
    void chay({ ...c, tieuDe: c.tieuDe || (t.text.trim() || t.kem[0]?.ten || 'Trò chuyện').replace(/\s+/g, ' ').slice(0, 70), contents });
  }, [chay]);

  const canNhapMa = useCallback(() => {
    const { st: s, passcode: p } = moiNhat.current;
    if (s?.passcode && !p) { setCanMa(true); return true; }
    return false;
  }, []);

  const gui = useCallback((t?: Partial<TinGui>) => {
    const m = moiNhat.current;
    const tin: TinGui = t ? { text: t.text ?? '', kem: t.kem ?? [], trich: t.trich ?? null } : { text: m.nhap, kem: m.kem, trich: m.trich };
    if (!tin.text.trim() && !tin.kem.length) return;
    if (canNhapMa()) { if (t) { setNhap(tin.text); setKem(tin.kem); } return; }
    if (!t) { setNhap(''); setKem([]); setTrich0(null); }
    if (m.busy) { setCho(c => (c ? { text: `${c.text}\n${tin.text}`.trim(), kem: [...c.kem, ...tin.kem], trich: tin.trich ?? c.trich } : tin)); return; }
    guiVao(m.cur, tin);
  }, [canNhapMa, guiVao]);

  // xong việc đang làm thì gửi tin đang chờ
  useEffect(() => {
    if (busy || !cho) return;
    setCho(null);
    guiVao(moiNhat.current.cur, cho);
  }, [busy, cho, guiVao]);

  const nho = useCallback((text: string, k: Kem[] = []) => {
    go('tro-ly');
    const m = moiNhat.current;
    if (m.busy) { gui({ text, kem: k }); return; }
    if (canNhapMa()) { setNhap(text); setKem(k); return; }
    guiVao(trong(), { text, kem: k, trich: null });
  }, [canNhapMa, gui, guiVao]);

  const dinhKem = useCallback(async (files: FileList | File[] | null) => {
    setErr('');
    for (const f of [...(files ?? [])]) {
      if (/\.(doc|xls)$/i.test(f.name)) { setErr(`“${f.name}” là kiểu file đời cũ. Cô mở bằng ${/doc$/i.test(f.name) ? 'Word' : 'Excel'}, chọn Lưu thành (Save As) kiểu ${/doc$/i.test(f.name) ? '.docx' : '.xlsx'} rồi đính kèm lại nhé.`); continue; }
      if (!/\.(docx|xlsx|pdf)$/i.test(f.name)) { setErr(`Em chỉ đọc được file Word, Excel, PDF. “${f.name}” em chưa nhận được.`); continue; }
      if (f.size > 30 * 1048576) { setErr(`“${f.name}” lớn quá 30 MB, em chưa nhận được.`); continue; }
      try { const t = await luuTaiLieu(f.name, await f.arrayBuffer(), 'tai-len'); setKem(k => [...k, { ten: t.ten, id: t.id }]); setFocus(n => n + 1); }
      catch (e) { setErr((e as Error).message); }
    }
  }, []);

  const lamTiep = useCallback(() => { if (!canNhapMa()) void chay(moiNhat.current.cur); }, [canNhapMa, chay]);
  const dung = useCallback(() => {
    if (Date.now() - batDau.current < 700) return; // bấm đúp nút Gửi: lần hai rơi trúng nút Dừng vừa hiện ra
    traCho(); // đã bảo dừng thì tin đang chờ cũng không tự chạy
    huy.current?.abort(); setStatus('Đang dừng…');
  }, [traCho]);
  const moi = useCallback(() => {
    if (moiNhat.current.busy) return;
    sessionStorage.removeItem('tlct.viec');
    setCur(trong()); setErr(''); setFocus(n => n + 1);
  }, []);
  const mo = useCallback((id: string) => {
    if (moiNhat.current.busy) return;
    void dsChat().then(l => { const c = l.find(x => x.id === id); if (c) { setCur(c); setErr(''); } });
  }, []);
  const xoa = useCallback(async (id: string) => {
    if (moiNhat.current.busy && moiNhat.current.cur.id === id) return;
    await xoaChat(id);
    if (moiNhat.current.cur.id === id) { sessionStorage.removeItem('tlct.viec'); setCur(trong()); setErr(''); }
    napDs();
  }, [napDs]);

  const v = useMemo<Chat>(() => ({
    cur, chats, busy, status, viet, err, setErr, st, cho, boCho: () => setCho(null), nhap, setNhap, kem, trich,
    boKem: id => setKem(k => k.filter(x => x.id !== id)), themKem: k => { setKem(l => (l.some(x => x.id === k.id) ? l : [...l, k])); setFocus(n => n + 1); },
    setTrich: t => { setTrich0(t); if (t) setFocus(n => n + 1); },
    dinhKem, gui, nho, lamTiep, dung, moi, mo, xoa, canMa, setCanMa, focus,
  }), [cur, chats, busy, status, viet, err, st, cho, nhap, kem, trich, dinhKem, gui, nho, lamTiep, dung, moi, mo, xoa, canMa, focus]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
