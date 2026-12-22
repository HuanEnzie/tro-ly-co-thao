/**
 * Kho tài liệu + lịch sử trò chuyện, lưu trong IndexedDB của trình duyệt (file của cô không rời máy cô).
 * Mỗi lần lưu là một bản MỚI (id mới): không có hàm ghi đè nội dung file.
 */

export type LoaiFile = 'docx' | 'xlsx' | 'pdf' | 'khac';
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
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((ok, fail) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('chats')) d.createObjectStore('chats', { keyPath: 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { dbp = null; fail(new Error('Trình duyệt không cho lưu dữ liệu (chế độ ẩn danh?).')); };
    });
  }
  return dbp;
}
function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
async function store(name: 'docs' | 'chats', mode: IDBTransactionMode = 'readonly') {
  return (await db()).transaction(name, mode).objectStore(name);
}

/** báo cho các trang đang mở biết kho vừa đổi */
const bus = new EventTarget();
export const onKhoChange = (fn: () => void) => { bus.addEventListener('doi', fn); return () => bus.removeEventListener('doi', fn); };
const bao = () => bus.dispatchEvent(new Event('doi'));

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// ---------------------------------------------------------------- tài liệu

const loaiOf = (ten: string): LoaiFile => (/\.docx$/i.test(ten) ? 'docx' : /\.xlsx$/i.test(ten) ? 'xlsx' : /\.pdf$/i.test(ten) ? 'pdf' : 'khac');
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
  // file máy tạo trùng tên bản cũ: thêm "-v2", "-v3"… để cô tải về không lẫn
  if (nguon !== 'tai-len') {
    const co = new Set((await dsTaiLieu()).map(t => t.ten));
    const m = ten.match(/^(.*?)(\.[a-z0-9]+)$/i) ?? [ten, ten, ''];
    for (let v = 2; co.has(ten); v++) ten = `${m[1]} -v${v}${m[2]}`;
  }
  const { text, kieu: k0, tuan } = await trichChu(ten, ab);
  const kieu = k0 === 'khac' && nguon === 'tro-ly' ? 'van-ban' : k0;
  const tl: TaiLieu = { id: newId(), ten, loai: loaiOf(ten), kieu, tuan, kichThuoc: ab.byteLength, ngay: Date.now(), nguon, text, data: ab };
  await req((await store('docs', 'readwrite')).put(tl));
  bao();
  return tl;
}

/** ghi tiếp vào BẢN NHÁP sửa tay (bản sao do máy tạo khi cô sửa lần đầu); file gốc không bao giờ bị ghi */
export async function capNhatNhap(id: string, data: ArrayBuffer): Promise<TaiLieu> {
  const t = await layTaiLieu(id);
  if (!t || !laNhap(t)) throw new Error('Chỉ ghi tiếp được vào bản sửa tay.');
  const { text, kieu, tuan } = await trichChu(t.ten, data);
  const moi: TaiLieu = { ...t, data: data.slice(0), text, kieu: kieu === 'khac' ? t.kieu : kieu, tuan: tuan ?? t.tuan, kichThuoc: data.byteLength, ngay: Date.now() };
  await req((await store('docs', 'readwrite')).put(moi));
  bao();
  return moi;
}
export const laNhap = (t: Pick<TaiLieu, 'ten' | 'nguon'>) => t.nguon === 'soat' && / \(sửa tay\)( -v\d+)?\.docx$/.test(t.ten);

/** lưu nhưng bỏ qua nếu kho đã có file cùng tên, cùng kích thước (nạp lại một file nhiều lần) */
export async function luuNeuMoi(ten: string, data: ArrayBuffer | Uint8Array, nguon: NguonTL): Promise<TaiLieu | null> {
  const size = data.byteLength;
  const co = (await dsTaiLieu()).find(t => t.ten === ten && t.kichThuoc === size);
  return co ? null : luuTaiLieu(ten, data, nguon);
}

export async function layTaiLieu(id: string): Promise<TaiLieu | undefined> {
  if (!id) return undefined;
  return req((await store('docs')).get(id)) as Promise<TaiLieu | undefined>;
}

export async function tatCaTaiLieu(): Promise<TaiLieu[]> {
  const all = (await req((await store('docs')).getAll())) as TaiLieu[];
  return all.sort((a, b) => b.ngay - a.ngay);
}

export async function dsTaiLieu(): Promise<TaiLieuTom[]> {
  return (await tatCaTaiLieu()).map(({ data: _d, text, ...r }) => ({ ...r, trich: text.slice(0, 160) }));
}

export async function xoaTaiLieu(id: string) {
  await req((await store('docs', 'readwrite')).delete(id));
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
  const all = (await req((await store('chats')).getAll())) as CuocTroChuyen[];
  return all.sort((a, b) => b.ngay - a.ngay);
}
export async function luuChat(c: CuocTroChuyen) { await req((await store('chats', 'readwrite')).put(c)); }
export async function xoaChat(id: string) { await req((await store('chats', 'readwrite')).delete(id)); }

// ---------------------------------------------------------------- sao lưu, chuyển máy

/** gói cả kho (file + hội thoại) thành một file .zip để cất hoặc mang sang máy khác */
export async function saoLuu(): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const z = new JSZip();
  const docs = await tatCaTaiLieu();
  for (const t of docs) z.file(`tai-lieu/${t.id}`, t.data);
  z.file('kho.json', JSON.stringify({ ban: 1, luc: Date.now(), docs: docs.map(({ data: _d, ...r }) => r), chats: await dsChat() }));
  return z.generateAsync({ type: 'blob', compression: 'STORE' });
}
/** thêm lại từ file sao lưu; file đã có trong kho thì bỏ qua, không ghi đè */
export async function khoiPhuc(f: Blob): Promise<{ themFile: number; themChat: number; boQua: number }> {
  const { default: JSZip } = await import('jszip');
  const z = await JSZip.loadAsync(f).catch(() => null);
  const meta = await z?.file('kho.json')?.async('string');
  if (!z || !meta) throw new Error('Đây không phải file sao lưu của trợ lý.');
  const k = JSON.parse(meta) as { docs: Omit<TaiLieu, 'data'>[]; chats: CuocTroChuyen[] };
  const coDoc = new Set((await dsTaiLieu()).map(t => t.id)), coChat = new Set((await dsChat()).map(c => c.id));
  let themFile = 0, themChat = 0, boQua = 0;
  for (const t of k.docs) {
    const data = await z.file(`tai-lieu/${t.id}`)?.async('arraybuffer');
    if (coDoc.has(t.id) || !data) { boQua++; continue; }
    await req((await store('docs', 'readwrite')).put({ ...t, data })); themFile++;
  }
  for (const c of k.chats) { if (coChat.has(c.id)) continue; await luuChat(c); themChat++; }
  bao();
  return { themFile, themChat, boQua };
}

// ---------------------------------------------------------------- tiện ích

const MIME: Record<LoaiFile, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  khac: 'application/octet-stream',
};
export function taiVe(t: Pick<TaiLieu, 'ten' | 'loai' | 'data'>) {
  const url = URL.createObjectURL(new Blob([t.data], { type: MIME[t.loai] }));
  const a = document.createElement('a');
  a.href = url; a.download = t.ten; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export async function taiVeId(id: string) { const t = await layTaiLieu(id); if (t) taiVe(t); }

export const coKb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export const KIEU_TEN: Record<string, string> = {
  'kh-ngay': 'KH ngày', 'kh-tuan': 'KH tuần', 'chuong-trinh': 'Chương trình', danh: 'Đánh giá',
  'danh-gia': 'Đánh giá cuối CĐ', 'danh-gia-bo-sung': 'Đánh giá bổ sung', khgd: 'File Chuẩn KHGD', 'van-ban': 'Văn bản', khac: 'Khác',
};
export const NGUON_TEN: Record<NguonTL, string> = { 'tai-len': 'Cô đưa vào', 'tro-ly': 'Trợ lý viết', soan: 'Trợ lý soạn', 'danh-gia': 'Bảng đánh giá', soat: 'Bản đã sửa' };
