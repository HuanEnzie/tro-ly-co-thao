import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { guardAi, parseAiJson } from '../ai/guard';
import { userMessage } from '../ai/prompt';
import type { ChainOptions } from './fixchain';
import { capNhatNhap, dsTaiLieu, luuNeuMoi, luuTaiLieu } from '../kho/db';
import { Program } from '../engine/types';
import bundled from '../data/chuong-trinh.json';
import { Item, Quota } from './types';
import { AI_CACHE, load, PASS_KEY, PROGRAM_KEY, save, sha } from './storage';

/** địa chỉ API soát bằng AI: cùng máy chủ khi dev / Vercel; khi chạy trên GitHub Pages thì đặt VITE_API_BASE = địa chỉ Vercel */
const API_URL = `${String(import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')}/api/review`;

export interface Session {
  program: Program;
  items: Item[];
  busy: boolean;
  quota: Quota | null;
  passcode: string;
  setPasscode: (v: string) => void;
  /** việc nạp file vừa rồi bị trục trặc gì (file hỏng, sai kiểu…) */
  loi: string;
  setLoi: (s: string) => void;
  /** tuần đang chọn (số tuần theo chương trình); dùng chung cho mọi trang */
  week: number | null;
  setWeek: (w: number) => void;
  /** file đang xem ở trang Soát giáo án */
  activeId: string | null;
  setActiveId: (id: string | null) => void;
  addFiles: (files: FileList | File[]) => Promise<void>;
  removeItem: (id: string) => void;
  loadProgram: (f: File) => Promise<void>;
  /** bỏ chương trình cô nạp, dùng lại bản cài sẵn; null = đang dùng bản cài sẵn */
  veChuongTrinhGoc: (() => Promise<void>) | null;
  runAi: (it: Item) => Promise<void>;
  /** tạo file (đã sửa).docx theo các mục chọn và tải về; không ghi đè file gốc */
  makeFixed: (it: Item, opt?: ChainOptions) => Promise<void>;
  /** thêm một file Word đã có trong bộ nhớ (bản sửa tay, bản máy soạn…) vào phiên và soát ngay */
  addBuffer: (name: string, data: ArrayBuffer | Uint8Array) => Promise<void>;
  /** cô sửa tay một ô ở trang Soát: thay ngay trong danh sách, ghi vào một bản “(sửa tay)” duy nhất trong Tài liệu */
  luuTay: (it: Item, name: string, data: ArrayBuffer) => Promise<void>;
  /** mở hộp chọn file Word (dùng ở nút “Soát file mới”) */
  pickFiles: () => void;
  pickProgram: () => void;
}

const Ctx = createContext<Session | null>(null);
export const useSession = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession phải nằm trong <SessionProvider>');
  return s;
};

/** tuần chứa ngày hôm nay (đọc “từ 16/11 đến 20/11/ 2026”); không có thì tuần đầu tiên */
export function currentWeek(program: Program, now = new Date()): number | null {
  for (const w of program.weeks) {
    const m = w.khoang.match(/(\d{1,2})\/(\d{1,2})\D+(\d{1,2})\/(\d{1,2})\D+(\d{4})/);
    if (!m) continue;
    const y = +m[5];
    const a = new Date(y, +m[2] - 1, +m[1]), b = new Date(y, +m[4] - 1, +m[3] + 2);
    if (now >= a && now < b) return w.tuan;
  }
  return program.weeks[0]?.tuan ?? null;
}

/** bộ máy soát (đọc Word, luật, căn hàng) chỉ nạp khi có file để soát, cho app mở nhanh */
const nap = async () => { const [c, s, f] = await Promise.all([import('../engine/checker'), import('../agent/soat-tuan'), import('./fixchain')]); soatCheo = c.checkMany; return { ...c, ...s, ...f }; };
let soatCheo: typeof import('../engine/checker').checkMany | null = null;

/** soát file; với KH ngày thêm các lỗi căn hàng/khớp cô–trẻ (mức "xem") */
async function checkItem(name: string, data: ArrayBuffer, program: Program) {
  const { soatFile, alignIssues, sortIssues, dedupe, countLevels } = await nap();
  const report = await soatFile(name, data, program);
  if (report.parsed.kind !== 'kh-ngay') return report;
  try {
    const extra = await alignIssues(data);
    if (!extra.length) return report;
    const issues = sortIssues(dedupe([...report.issues, ...extra]));
    return { ...report, issues, counts: countLevels(issues) };
  } catch { return report; }
}

/** soát chéo KH tuần ↔ KH ngày khi có cả hai */
function relink(list: Item[]): Item[] {
  if (!soatCheo) return list; // chưa soát file nào
  const base = list.map(i => ({ ...i.report, issues: i.report.issues.filter(x => x.rule !== 'khop.tuan-ngay') }));
  const linked = soatCheo(base);
  return list.map((i, k) => ({ ...i, report: linked[k] }));
}

const MOI = (e: unknown) => (/^(Failed to fetch|NetworkError|Load failed)/i.test((e as Error).message) ? 'Không kết nối được máy chủ. Cô kiểm tra mạng rồi thử lại.' : (e as Error).message);

export function SessionProvider({ children, onFilesAdded }: { children: ReactNode; onFilesAdded?: () => void }) {
  const [program, setProgram] = useState<Program>(() => load<Program>(PROGRAM_KEY) ?? (bundled as Program));
  const [items, setItems] = useState<Item[]>([]);
  const [rieng, setRieng] = useState(() => !!load<Program>(PROGRAM_KEY));
  const [busy, setBusy] = useState(false);
  const [loi, setLoi] = useState('');
  const coSan = useRef(items);
  coSan.current = items;
  const [quota, setQuota] = useState<Quota | null>(null);
  const [passcode, setPass] = useState(() => load<string>(PASS_KEY) ?? '');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [weekSel, setWeek] = useState<number | null>(null);
  const week = weekSel ?? currentWeek(program);
  const fileRef = useRef<HTMLInputElement>(null);
  const progRef = useRef<HTMLInputElement>(null);

  useEffect(() => { fetch(API_URL).then(r => r.json()).then(setQuota).catch(() => setQuota(null)); }, []);

  const addNamed = useCallback(async (list: { name: string; data: ArrayBuffer }[]) => {
    if (!list.length) return;
    setBusy(true);
    const hong: string[] = [];
    try {
      const fresh: Item[] = [];
      let cu = ''; // file đã mở sẵn (bấm hai lần, chọn lại đúng file đó): sang file đó, không mở thêm
      for (const f of list) {
        const hash = await sha(f.data);
        const co = [...coSan.current, ...fresh].find(x => x.hash === hash && x.name === f.name);
        if (co) { cu ||= co.id; continue; }
        const report = await checkItem(f.name, f.data, program).catch(() => null);
        if (!report) { hong.push(f.name); continue; }
        const cached = load<Item['ai']>(AI_CACHE + hash);
        fresh.push({ id: `${hash}-${Date.now()}-${Math.random()}`, name: f.name, data: f.data, hash, report, ai: cached ?? undefined });
        luuNeuMoi(f.name, f.data, 'tai-len').catch(() => undefined); // giữ một bản trong kho tài liệu
      }
      if (fresh.length) setItems(prev => relink([...prev, ...fresh]));
      if (fresh.length || cu) { setActiveId(fresh[0]?.id ?? cu); onFilesAdded?.(); }
      if (hong.length) setLoi(`Em không mở được ${hong.map(x => `“${x}”`).join(', ')}. File có thể bị hỏng hoặc có đặt mật khẩu. Cô mở bằng Word, lưu lại rồi thử lần nữa nhé.`);
    } finally { setBusy(false); }
  }, [program, onFilesAdded]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    setLoi('');
    const list: { name: string; data: ArrayBuffer }[] = [];
    const la = [...files].filter(f => !/\.docx$/i.test(f.name)); // `files` bị xoá ngay sau khi ô chọn file đặt lại
    for (const f of [...files].filter(f => /\.docx$/i.test(f.name))) list.push({ name: f.name, data: await f.arrayBuffer() });
    await addNamed(list);
    if (la.length) setLoi(la.some(f => /\.doc$/i.test(f.name))
      ? `“${la[0].name}” là file Word đời cũ. Cô mở bằng Word, chọn Lưu thành (Save As) kiểu .docx rồi đưa lại nhé.`
      : `Em chỉ soát được file Word (.docx). “${la[0].name}” em chưa nhận được.`);
  }, [addNamed]);

  const addBuffer = useCallback(async (name: string, data: ArrayBuffer | Uint8Array) => {
    const ab = data instanceof ArrayBuffer ? data : (data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
    await addNamed([{ name, data: ab }]);
  }, [addNamed]);

  const luuTay = useCallback(async (it: Item, name: string, data: ArrayBuffer) => {
    const kho = it.tay ? await capNhatNhap(it.tay, data) : await luuTaiLieu(name, data, 'soat');
    const report = await checkItem(kho.ten, data, program);
    const hash = await sha(data);
    setItems(prev => relink(prev.map(x => (x.id === it.id ? { ...x, tay: kho.id, name: kho.ten, data, hash, report, ai: undefined, fixed: undefined } : x))));
  }, [program]);

  const doiChuongTrinh = useCallback(async (p: Program) => {
    setProgram(p);
    // soát lại các file đang mở theo chương trình mới
    const again = await Promise.all(coSan.current.map(async i => ({ ...i, report: await checkItem(i.name, i.data, p) })));
    setItems(relink(again));
  }, []);
  const loadProgram = useCallback(async (f: File) => {
    setLoi('');
    const p = await Promise.all([f.arrayBuffer(), nap()]).then(([b, m]) => m.readProgram(b)).catch(() => null);
    if (!p || !p.weeks.length) { setLoi(`Em không thấy bảng chương trình trong “${f.name}”. Chương trình đang dùng vẫn giữ nguyên.`); return; }
    save(PROGRAM_KEY, p);
    setRieng(true);
    await doiChuongTrinh(p);
  }, [doiChuongTrinh]);
  const veGoc = useCallback(async () => {
    localStorage.removeItem(PROGRAM_KEY);
    setRieng(false); setLoi('');
    await doiChuongTrinh(bundled as Program);
  }, [doiChuongTrinh]);

  const runAi = useCallback(async (it: Item) => {
    setItems(prev => prev.map(x => (x.id === it.id ? { ...x, aiBusy: true, aiError: undefined } : x)));
    try {
      const rule = it.report.issues.filter(i => i.source === 'luat');
      const res = await fetch(API_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: userMessage(it.report.parsed, rule), passcode }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Máy chủ đang bận (lỗi ${res.status}). Cô thử lại sau ít phút nhé.`);
      const g = guardAi(parseAiJson(body.text), it.report.parsed, rule);
      const ai = { issues: g.issues, dropped: g.dropped.length, model: body.model };
      save(AI_CACHE + it.hash, ai);
      setQuota(q => (q ? { ...q, used: body.used, limit: body.limit } : q));
      setItems(prev => prev.map(x => (x.id === it.id ? { ...x, ai, aiBusy: false } : x)));
    } catch (e) {
      setItems(prev => prev.map(x => (x.id === it.id ? { ...x, aiBusy: false, aiError: MOI(e) } : x)));
    }
  }, [passcode]);

  const makeFixed = useCallback(async (it: Item, opt: ChainOptions = {}) => {
    const { data, changes, align, fill } = await (await nap()).runFixChain(it.data, { hdSpace: it.report.parsed.kind === 'kh-ngay', ...opt });
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    const name = it.name.replace(/\.docx$/i, ' (đã sửa).docx');
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    const kho = await luuNeuMoi(name, data as Uint8Array, 'soat').catch(() => null);
    const idKho = kho?.id ?? (await dsTaiLieu().catch(() => [])).find(t => t.ten === name && t.kichThuoc === data.byteLength)?.id;
    setItems(prev => prev.map(x => (x.id === it.id ? { ...x, fixed: { url, name, changes, align, fill, idKho } } : x)));
  }, []);

  const removeItem = useCallback((id: string) => setItems(prev => relink(prev.filter(x => x.id !== id))), []);
  const setPasscode = useCallback((v: string) => { setPass(v); save(PASS_KEY, v); }, []);

  const value = useMemo<Session>(() => ({
    program, veChuongTrinhGoc: rieng ? veGoc : null, items, busy, loi, setLoi, quota, passcode, setPasscode, week, setWeek, activeId, setActiveId, addFiles, removeItem, loadProgram, runAi, makeFixed, addBuffer, luuTay,
    pickFiles: () => fileRef.current?.click(), pickProgram: () => progRef.current?.click(),
  }), [program, rieng, veGoc, items, busy, loi, quota, passcode, setPasscode, week, activeId, addFiles, removeItem, loadProgram, runAi, makeFixed, addBuffer, luuTay]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <input ref={fileRef} type="file" accept=".docx" multiple hidden onChange={e => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
      <input ref={progRef} type="file" accept=".docx" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void loadProgram(f); e.target.value = ''; }} />
    </Ctx.Provider>
  );
}
