/**
 * Kho tài liệu + lịch sử trò chuyện, lưu trong IndexedDB của trình duyệt (file của cô không rời máy cô).
 * Mỗi lần lưu là một bản MỚI (id mới): không có hàm ghi đè nội dung file.
 */

export type LoaiFile = 'docx' | 'xlsx' | 'pptx' | 'pdf' | 'khac';
export type NguonTL = 'tai-len' | 'tro-ly' | 'soan' | 'danh-gia' | 'soat';

export interface TaiLieu {
  id: string;
  ten: string;
  loai: LoaiFile;
  /** loại văn bản máy nhận ra: kh-ngay / kh-tuan / chuong-trinh / danh-gia / khgd / khac */
  kieu: string;
  tuan?: number;
  kichThuoc: number;
  /** thời điểm lưu (ms) */
  ngay: number;
  nguon: NguonTL;
  /** chữ trích ra để tìm và cho trợ lý đọc */
  text: string;
  data: ArrayBuffer;
}
/** đủ chữ, không kèm nội dung file: dùng để tìm, đối chiếu mà không phải đọc hết file vào bộ nhớ */
export type TaiLieuChu = Omit<TaiLieu, 'data'>;
export type TaiLieuTom = Omit<TaiLieu, 'data' | 'text'> & { trich: string };

export interface ChatPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}
export interface ChatContent { role: 'user' | 'model'; parts: ChatPart[] }
export interface CuocTroChuyen { id: string; tieuDe: string; ngay: number; contents: ChatContent[] }

const DB = 'tlct-kho';
/** bảng chữ của kho (không có nội dung file), dựng lại được từ kho nên để ở kho riêng: kho chính giữ nguyên bản 1, bản cũ của app vẫn mở được */
const DB_CHU = 'tlct-kho-chu';
type TenKho = 'docs' | 'chats' | 'chu';

const mo = new Map<string, Promise<IDBDatabase>>();
function moDb(ten: string, bang: string[]): Promise<IDBDatabase> {
  let p = mo.get(ten);
  if (!p) {
    const quen = () => { if (mo.get(ten) === p) mo.delete(ten); };
    p = new Promise<IDBDatabase>((ok, fail) => {
      const r = indexedDB.open(ten, 1);
      r.onupgradeneeded = () => { for (const b of bang) if (!r.result.objectStoreNames.contains(b)) r.result.createObjectStore(b, { keyPath: 'id' }); };
      r.onsuccess = () => {
        const d = r.result;
        d.onclose = quen; // trình duyệt tự ngắt (Safari khi app nằm nền lâu)
        d.onversionchange = () => { quen(); d.close(); };
        ok(d);
      };
      r.onerror = () => { quen(); fail(new Error('Trình duyệt không cho lưu dữ liệu (chế độ ẩn danh?).')); };
    });
    mo.set(ten, p);
  }
  return p;
}

const loiGhi = (e: DOMException | null) => (e?.name === 'QuotaExceededError'
  ? new Error('Máy hết chỗ lưu nên em chưa lưu được. Cô vào Tài liệu tải file sao lưu, xoá bớt file cũ rồi làm lại nhé.')
  : e ?? new Error('Chưa lưu được vào máy, cô thử lại giúp em.'));

/** một lượt đọc / ghi. Ghi thì chờ tới lúc dữ liệu đã xuống máy hẳn mới báo xong (hết chỗ thường chỉ lộ ra ở bước cuối). */
async function lam<T>(ten: TenKho, che: IDBTransactionMode, viec: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const chay = async () => {
    const d = await (ten === 'chu' ? moDb(DB_CHU, ['chu']) : moDb(DB, ['docs', 'chats']));
    return d.transaction(ten, che, { durability: che === 'readwrite' && ten !== 'chu' ? 'strict' : 'default' });
  };
  let t: IDBTransaction;
  try { t = await chay(); } catch (e) {
    if ((e as Error).name !== 'InvalidStateError') throw e;
    mo.clear(); t = await chay(); // kết nối cũ vừa bị ngắt: mở lại
  }
  return new Promise<T>((ok, fail) => {
    const r = viec(t.objectStore(ten));
    t.oncomplete = () => ok(r.result);
    t.onabort = () => fail(loiGhi(t.error ?? r.error));
  });
}

/** kiểm rồi ghi phải liền một mạch, kể cả khi cô mở hai thẻ */
const khoa = <T,>(f: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request('tlct-kho', f) as Promise<T> : f());

/** xin trình duyệt đừng tự dọn kho (Chrome tự quyết, Safari cho khi đã cài ra màn hình chính) */
let daXin = false;
function giuKho() {
  if (daXin) return;
  daXin = true;
  void navigator.storage?.persisted?.().then(co => co || navigator.storage.persist()).catch(() => undefined);
}

/** báo cho các trang đang mở, cả ở thẻ khác, biết kho vừa đổi */
const bus = new EventTarget();
/** lượt đọc bảng chữ đang chạy, nhiều nơi hỏi cùng lúc thì dùng chung */
let dangDoc: Promise<TaiLieuChu[]> | null = null;
const kenh = typeof window === 'undefined' || typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('tlct-kho');
if (kenh) kenh.onmessage = () => { dangDoc = null; bus.dispatchEvent(new Event('doi')); };
export const onKhoChange = (fn: () => void) => { bus.addEventListener('doi', fn); return () => bus.removeEventListener('doi', fn); };
const bao = () => { bus.dispatchEvent(new Event('doi')); kenh?.postMessage(1); };

/** ghi một file: nội dung vào kho chính, phần chữ vào bảng chữ */
async function ghiFile(tl: TaiLieu) {
  await lam('docs', 'readwrite', s => s.put(tl));
  dangDoc = null; // lượt đọc đang chạy không thấy file này: lần gọi sau phải đọc lại
  const { data: _d, ...chu } = tl;
  await lam('chu', 'readwrite', s => s.put(chu)).catch(() => lam('chu', 'readwrite', s => s.delete(tl.id)).catch(() => undefined)); // thiếu thì lần đọc sau tự dựng lại
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// ---------------------------------------------------------------- tài liệu

const loaiOf = (ten: string): LoaiFile => (/\.docx$/i.test(ten) ? 'docx' : /\.xlsx$/i.test(ten) ? 'xlsx' : /\.pptx$/i.test(ten) ? 'pptx' : /\.pdf$/i.test(ten) ? 'pdf' : 'khac');
const MAX_TEXT = 300_000;

/** trích chữ từ docx / xlsx (để tìm và cho trợ lý đọc); lỗi thì trả chuỗi rỗng */
export async function trichChu(ten: string, data: ArrayBuffer): Promise<{ text: string; kieu: string; tuan?: number }> {
  try {
    if (loaiOf(ten) === 'docx') {
      const { readDocx } = await import('../engine/docx');
      const { checkDoc } = await import('../engine/checker');
      const doc = await readDocx(data);
      const out: string[] = [];
      for (const b of doc.blocks) {
        if (b.t === 'p') { if (b.text.trim()) out.push(b.text); continue; }
        for (const row of b.tbl.rows) {
          const cells = row.cells.filter(c => c.vMerge !== 'continue').map(c => c.lines.filter(l => l.trim()).join(' / '));
          if (cells.some(Boolean)) out.push(`| ${cells.join(' | ')} |`);
        }
      }
      let kieu = 'khac', tuan: number | undefined;
      try { const p = checkDoc(ten, doc, null).parsed; kieu = p.kind; tuan = p.tuan ?? undefined; } catch { /* không nhận ra loại */ }
      return { text: out.join('\n').slice(0, MAX_TEXT), kieu, tuan };
    }
    if (loaiOf(ten) === 'xlsx') {
      const { openXlsx } = await import('../khgd/xlsx');
      const wb = await openXlsx(data);
      const out: string[] = [];
      wb.eachSheet(ws => {
        out.push(`## Sheet: ${ws.name}`);
        ws.eachRow({ includeEmpty: false }, row => {
          const v: string[] = [];
          row.eachCell({ includeEmpty: true }, c => {
            if (c.isMerged && c.master !== c) { v.push(''); return; } // ô gộp: chỉ lấy ô chính
            const x = c.value as unknown;
            let s = '';
            if (x == null) s = '';
            else if (typeof x === 'object' && x && 'richText' in x) s = (x as { richText: { text: string }[] }).richText.map(r => r.text).join('');
            else if (typeof x === 'object' && x && 'result' in x) s = String((x as { result: unknown }).result ?? '');
            else if (typeof x === 'object' && x && 'formula' in x) s = '';
            else if (x instanceof Date) s = x.toLocaleDateString('vi-VN');
            else s = String(x);
            v.push(s.replace(/\s+/g, ' ').trim());
          });
          while (v.length && !v[v.length - 1]) v.pop();
          if (v.some(Boolean)) out.push(`| ${v.join(' | ')} |`);
        });
      });
      const all = out.join('\n');
      const sheets = wb.worksheets.map(w => w.name).join('|');
      const kieu = /Thước đo|Dự kiến|TH ND|KHGD/i.test(sheets) ? 'khgd'
        : /ĐÁNH GIÁ BỔ SUNG/i.test(all.slice(0, 1500)) ? 'danh-gia-bo-sung'
        : /ĐÁNH GIÁ (TRẺ )?CUỐI CHỦ ĐỀ|TỔNG HỢP ĐÁNH GIÁ/i.test(all.slice(0, 1500)) ? 'danh-gia' : 'khac';
      return { text: all.slice(0, MAX_TEXT), kieu };
    }
  } catch { /* file hỏng: vẫn lưu, chỉ không có chữ */ }
  return { text: '', kieu: 'khac' };
}

/** lưu một file thành bản mới trong kho; trả về bản đã lưu */
export async function luuTaiLieu(ten: string, data: ArrayBuffer | Uint8Array, nguon: NguonTL): Promise<TaiLieu> {
  const ab = data instanceof Uint8Array ? (data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer) : data.slice(0);
  const { text, kieu: k0, tuan } = await trichChu(ten, ab);
  const kieu = k0 === 'khac' && nguon === 'tro-ly' ? 'van-ban' : k0;
  const tl = await khoa(async () => {
    // file máy tạo trùng tên bản cũ: thêm "-v2", "-v3"… để cô tải về không lẫn
    if (nguon !== 'tai-len') {
      const co = new Set((await tatCaChu()).map(t => t.ten));
      const m = ten.match(/^(.*?)(\.[a-z0-9]+)$/i) ?? [ten, ten, ''];
      for (let v = 2; co.has(ten); v++) ten = `${m[1]} -v${v}${m[2]}`;
    }
    const moi: TaiLieu = { id: newId(), ten, loai: loaiOf(ten), kieu, tuan, kichThuoc: ab.byteLength, ngay: Date.now(), nguon, text, data: ab };
    await ghiFile(moi);
    return moi;
  });
  giuKho();
  bao();
  return tl;
}

const luot = new Map<string, number>(), xong = new Map<string, number>();
/**
 * Ghi tiếp vào BẢN NHÁP sửa tay (bản sao do máy tạo khi cô sửa lần đầu); file gốc không bao giờ bị ghi.
 * `tuNgay` = `ngay` của bản mà khung sửa đang giữ: nếu thẻ khác đã ghi bản mới hơn thì lưu thành bản riêng, không đè lên nhau.
 */
export async function capNhatNhap(id: string, data: ArrayBuffer, tuNgay?: number): Promise<TaiLieu> {
  const t0 = await layTaiLieu(id);
  if (!t0 || !laNhap(t0)) throw new Error('Chỉ ghi tiếp được vào bản sửa tay.');
  const n = (luot.get(id) ?? 0) + 1;
  luot.set(id, n);
  const { text, kieu, tuan } = await trichChu(t0.ten, data);
  const kq = await khoa(async () => {
    const t = await layTaiLieu(id);
    if (!t) return null; // vừa bị xoá ở nơi khác
    if ((xong.get(id) ?? 0) > n) return t; // lần lưu sau đã ghi xong trước lần này
    if (tuNgay != null && t.ngay !== tuNgay) return null;
    const moi: TaiLieu = { ...t, data: data.slice(0), text, kieu: kieu === 'khac' ? t.kieu : kieu, tuan: tuan ?? t.tuan, kichThuoc: data.byteLength, ngay: Math.max(Date.now(), t.ngay + 1) };
    await ghiFile(moi);
    xong.set(id, n);
    return moi;
  });
  if (!kq) return luuTaiLieu(t0.ten, data, 'soat');
  bao();
  return kq;
}
export const laNhap = (t: Pick<TaiLieu, 'ten' | 'nguon'>) => t.nguon === 'soat' && / \(sửa tay\)( -v\d+)?\.docx$/.test(t.ten);

const giong = (a: ArrayBuffer, b: Uint8Array) => { const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]); };
const byte = (d: ArrayBuffer | Uint8Array) => (d instanceof Uint8Array ? d : new Uint8Array(d));

/** lưu nhưng bỏ qua nếu kho đã có đúng file đó: cùng tên, nội dung giống từng byte (nạp lại một file nhiều lần) */
export async function luuNeuMoi(ten: string, data: ArrayBuffer | Uint8Array, nguon: NguonTL): Promise<TaiLieu | null> {
  for (const c of (await tatCaChu()).filter(t => t.ten === ten && t.kichThuoc === data.byteLength)) {
    const t = await layTaiLieu(c.id);
    if (t && giong(t.data, byte(data))) return null;
  }
  return luuTaiLieu(ten, data, nguon);
}

export async function layTaiLieu(id: string): Promise<TaiLieu | undefined> {
  if (!id) return undefined;
  return lam('docs', 'readonly', s => s.get(id)) as Promise<TaiLieu | undefined>;
}

/** cả kho kèm nội dung file (nặng). Chỉ cần tên, loại, chữ thì dùng tatCaChu */
export async function tatCaTaiLieu(): Promise<TaiLieu[]> {
  const all = (await lam('docs', 'readonly', s => s.getAll())) as TaiLieu[];
  return all.sort((a, b) => b.ngay - a.ngay);
}

/** mọi tài liệu kèm chữ, không kèm nội dung file; file nào chưa có trong bảng chữ (lưu bằng bản cũ của app) thì thêm vào */
export async function tatCaChu(): Promise<TaiLieuChu[]> {
  if (dangDoc) return [...await dangDoc];
  const p = (async () => {
    const [ids, co] = await Promise.all([lam('docs', 'readonly', s => s.getAllKeys()) as Promise<string[]>, lam('chu', 'readonly', s => s.getAll()).catch(() => []) as Promise<TaiLieuChu[]>]);
    const m = new Map(co.map(t => [t.id, t])), out: TaiLieuChu[] = [];
    for (const id of ids) {
      let t = m.get(id);
      if (!t) {
        const d = await layTaiLieu(id);
        if (!d) continue;
        const { data: _d, ...chu } = d;
        t = chu;
        await lam('chu', 'readwrite', s => s.put(chu)).catch(() => undefined);
      }
      m.delete(id);
      out.push(t);
    }
    for (const id of m.keys()) await lam('chu', 'readwrite', s => s.delete(id)).catch(() => undefined);
    return out.sort((a, b) => b.ngay - a.ngay);
  })();
  dangDoc = p;
  try { return [...await p]; } finally { if (dangDoc === p) dangDoc = null; }
}

export async function dsTaiLieu(): Promise<TaiLieuTom[]> {
  return (await tatCaChu()).map(({ text, ...r }) => ({ ...r, trich: text.slice(0, 160) }));
}

/** đổi tên file, giữ nguyên đuôi; trùng tên file khác thì báo để cô chọn tên khác */
export async function doiTen(id: string, ten: string): Promise<TaiLieu> {
  const kq = await khoa(async () => {
    const t = await layTaiLieu(id);
    if (!t) throw new Error('File này đã bị xoá khỏi Tài liệu.');
    const duoi = t.ten.match(/\.[a-z0-9]+$/i)?.[0] ?? '';
    let goc = ten.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (duoi && goc.toLowerCase().endsWith(duoi.toLowerCase())) goc = goc.slice(0, -duoi.length).trim();
    if (!goc) throw new Error('Tên file đang để trống.');
    const moi = goc + duoi;
    if (moi === t.ten) return t;
    if ((await tatCaChu()).some(x => x.id !== id && x.ten === moi)) throw new Error('Đã có file khác mang tên này.');
    const tl = { ...t, ten: moi };
    await ghiFile(tl);
    return tl;
  });
  bao();
  return kq;
}

export async function xoaTaiLieu(id: string) {
  await lam('docs', 'readwrite', s => s.delete(id));
  dangDoc = null;
  await lam('chu', 'readwrite', s => s.delete(id)).catch(() => undefined);
  bao();
}

/** bỏ dấu để tìm không phân biệt dấu */
export const khongDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export function khop(t: Pick<TaiLieu, 'ten' | 'text' | 'kieu'> & { tuan?: number }, tuKhoa: string): number {
  const q = khongDau(tuKhoa).split(/\s+/).filter(Boolean);
  if (!q.length) return 1;
  const ten = khongDau(t.ten), text = khongDau(t.text);
  let diem = 0;
  for (const w of q) {
    if (ten.includes(w)) diem += 3;
    else if (text.includes(w)) diem += 1;
    else if (t.tuan != null && w === String(t.tuan)) diem += 2;
    else return 0;
  }
  return diem;
}

// ---------------------------------------------------------------- trò chuyện

export async function dsChat(): Promise<CuocTroChuyen[]> {
  const all = (await lam('chats', 'readonly', s => s.getAll())) as CuocTroChuyen[];
  return all.sort((a, b) => b.ngay - a.ngay);
}
export async function luuChat(c: CuocTroChuyen) { await lam('chats', 'readwrite', s => s.put(c)); giuKho(); }
export async function xoaChat(id: string) { await lam('chats', 'readwrite', s => s.delete(id)); }

// ---------------------------------------------------------------- sao lưu, chuyển máy

/** thiết lập của cô trong localStorage (chương trình đã nạp, danh sách trẻ, cấu hình đánh giá); không cất mã truy cập và phần nhớ tạm của AI */
const laThietLap = (k: string) => k.startsWith('tlct.') && k !== 'tlct.passcode' && !k.startsWith('tlct.ai.');

/** gói cả kho (file + hội thoại + thiết lập) thành một file .zip để cất hoặc mang sang máy khác */
export async function saoLuu(): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const z = new JSZip();
  const docs = await tatCaTaiLieu();
  for (const t of docs) z.file(`tai-lieu/${t.id}`, t.data);
  const thietLap = Object.fromEntries(Object.keys(localStorage).filter(laThietLap).map(k => [k, localStorage.getItem(k)]));
  z.file('kho.json', JSON.stringify({ ban: 1, luc: Date.now(), docs: docs.map(({ data: _d, ...r }) => r), chats: await dsChat(), thietLap }));
  return z.generateAsync({ type: 'blob', compression: 'STORE' });
}
/**
 * Thêm lại từ file sao lưu, không ghi đè: file đã có thì bỏ qua; bản sửa tay cùng gốc mà nội dung khác thì thêm thành bản riêng;
 * hội thoại thì giữ bản có nhiều lượt hơn; thiết lập chỉ điền chỗ còn trống. `hong` = số file có tên mà thiếu nội dung trong gói.
 */
export async function khoiPhuc(f: Blob): Promise<{ themFile: number; themChat: number; boQua: number; hong: number }> {
  const { default: JSZip } = await import('jszip');
  const z = await JSZip.loadAsync(f).catch(() => null);
  const meta = await z?.file('kho.json')?.async('string');
  if (!z || !meta) throw new Error('Đây không phải file sao lưu của trợ lý.');
  const k = JSON.parse(meta) as { docs: TaiLieuChu[]; chats: CuocTroChuyen[]; thietLap?: Record<string, string> };
  const coDoc = new Map((await tatCaChu()).map(t => [t.id, t])), coChat = new Map((await dsChat()).map(c => [c.id, c]));
  let themFile = 0, themChat = 0, boQua = 0, hong = 0;
  try {
    for (const t of k.docs) {
      const cu = coDoc.get(t.id);
      if (cu && cu.ngay === t.ngay && cu.kichThuoc === t.kichThuoc) { boQua++; continue; }
      const data = await z.file(`tai-lieu/${t.id}`)?.async('arraybuffer');
      if (!data) { hong++; continue; }
      if (!cu) { await ghiFile({ ...t, data }); themFile++; continue; }
      const ten = t.ten.replace(/(\.[a-z0-9]+)?$/i, ' (từ bản sao lưu)$1');
      const trung = [cu, ...[...coDoc.values()].filter(x => x.ten === ten)];
      const ds = await Promise.all(trung.map(x => layTaiLieu(x.id)));
      if (ds.some(x => x && giong(x.data, byte(data)))) { boQua++; continue; }
      await ghiFile({ ...t, id: newId(), ten, data }); themFile++;
    }
    for (const c of k.chats) {
      const cu = coChat.get(c.id);
      if (cu && cu.contents.length >= c.contents.length) continue;
      await luuChat(c); themChat++;
    }
  } catch (e) {
    throw new Error(`${(e as Error).message} (Đã thêm lại được ${themFile} file, ${themChat} việc.)`);
  } finally { bao(); }
  for (const [ten, v] of Object.entries(k.thietLap ?? {})) if (laThietLap(ten) && v != null && localStorage.getItem(ten) === null) localStorage.setItem(ten, v);
  giuKho();
  return { themFile, themChat, boQua, hong };
}

// ---------------------------------------------------------------- tiện ích

const MIME: Record<LoaiFile, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pdf: 'application/pdf',
  khac: 'application/octet-stream',
};
export function taiVe(t: Pick<TaiLieu, 'ten' | 'loai' | 'data'>) {
  const url = URL.createObjectURL(new Blob([t.data], { type: MIME[t.loai] }));
  const a = document.createElement('a');
  a.href = url; a.download = t.ten; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export async function taiVeId(id: string) { const t = await layTaiLieu(id); if (t) taiVe(t); }

export const coKb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const KIEU_TEN: Record<string, string> = {
  'kh-ngay': 'KH ngày', 'kh-tuan': 'KH tuần', 'chuong-trinh': 'Chương trình', danh: 'Đánh giá',
  'danh-gia': 'Đánh giá cuối CĐ', 'danh-gia-bo-sung': 'Đánh giá bổ sung', khgd: 'File Chuẩn KHGD', 'van-ban': 'Văn bản', khac: 'Khác',
};
export const NGUON_TEN: Record<NguonTL, string> = { 'tai-len': 'Cô đưa vào', 'tro-ly': 'Trợ lý viết', soan: 'Trợ lý soạn', 'danh-gia': 'Bảng đánh giá', soat: 'Bản đã sửa' };
