import type ExcelJSNs from 'exceljs';

export type Workbook = ExcelJSNs.Workbook;
export type Worksheet = ExcelJSNs.Worksheet;

/** nạp ExcelJS khi cần (thư viện nặng, chỉ trang Đánh giá dùng) */
export async function excel(): Promise<typeof ExcelJSNs> {
  const m = (await import('exceljs')) as unknown as { default?: typeof ExcelJSNs } & typeof ExcelJSNs;
  return m.default ?? m;
}

export async function openXlsx(buf: ArrayBuffer): Promise<Workbook> {
  const X = await excel();
  const wb = new X.Workbook();
  try { await wb.xlsx.load(buf); } catch {
    throw new Error('Không mở được file này. Cô chọn file Excel dạng .xlsx (nếu là .xls cũ thì mở bằng Excel rồi “Lưu thành” .xlsx).');
  }
  return wb;
}

/** chữ trong một ô, gộp khoảng trắng; công thức thì lấy kết quả đã lưu */
export function txt(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date) return `${v.getDate()}/${v.getMonth() + 1}/${v.getFullYear()}`;
  if (typeof v === 'object') {
    const o = v as { richText?: { text: string }[]; result?: unknown; text?: unknown; formula?: string };
    if (o.richText) return txt(o.richText.map(r => r.text).join(''));
    if ('result' in o) return txt(o.result);
    if (o.text != null) return txt(o.text);
  }
  return '';
}

export const cellTxt = (ws: Worksheet, r: number, c: number) => txt(ws.getCell(r, c).value);

export function findSheet(wb: Workbook, ...keys: string[]): Worksheet | undefined {
  const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  return wb.worksheets.find(w => keys.some(k => norm(w.name).includes(norm(k))));
}

export const nums = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
