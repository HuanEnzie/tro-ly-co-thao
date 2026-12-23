import { useEffect, useState } from 'react';

interface O { chu: string; span: number; row: number; dam: boolean; giua: boolean; nen?: string }
interface To { ten: string; hang: O[][]; cat: boolean }
const MAX_H = 400, MAX_C = 60;

function chuCua(x: unknown): string {
  if (x == null) return '';
  if (x instanceof Date) return x.toLocaleDateString('vi-VN', { timeZone: 'UTC' });
  if (typeof x === 'object') {
    const o = x as { richText?: { text: string }[]; result?: unknown; text?: unknown };
    if (o.richText) return o.richText.map(r => r.text).join('');
    if ('result' in o) return chuCua(o.result);
    if ('text' in o) return chuCua(o.text);
    return '';
  }
  return String(x);
}

async function doc(data: ArrayBuffer): Promise<To[]> {
  const { openXlsx } = await import('../khgd/xlsx');
  const wb = await openXlsx(data);
  return wb.worksheets.filter(w => w.state === 'visible' || !w.state).map(ws => {
    const nR = Math.min(ws.rowCount, MAX_H), nC = Math.min(ws.columnCount, MAX_C);
    // ô gộp: ô chính biết mình rộng mấy cột, cao mấy hàng; ô bị gộp thì bỏ qua
    const gop = new Map<string, { r: number; c: number }>();
    const hang: O[][] = [];
    for (let r = 1; r <= nR; r++) for (let c = 1; c <= nC; c++) {
      const x = ws.getCell(r, c);
      if (x.isMerged && x.master !== x) { const k = x.master.address, m = gop.get(k) ?? { r: 0, c: 0 }; gop.set(k, { r: Math.max(m.r, r), c: Math.max(m.c, c) }); }
    }
    for (let r = 1; r <= nR; r++) {
      if (ws.getRow(r).hidden) continue;
      const row: O[] = [];
      for (let c = 1; c <= nC; c++) {
        const x = ws.getCell(r, c);
        if (x.isMerged && x.master !== x) continue;
        const m = gop.get(x.address);
        const argb = x.fill?.type === 'pattern' ? x.fill.fgColor?.argb : undefined;
        row.push({ chu: chuCua(x.value), span: m ? m.c - c + 1 : 1, row: m ? m.r - r + 1 : 1, dam: !!x.font?.bold, giua: x.alignment?.horizontal === 'center', nen: argb && argb.length === 8 ? `#${argb.slice(2)}` : undefined });
      }
      hang.push(row);
    }
    while (hang.length && hang[hang.length - 1].every(o => !o.chu)) hang.pop();
    return { ten: ws.name, hang, cat: ws.rowCount > MAX_H || ws.columnCount > MAX_C };
  }).filter(t => t.hang.length);
}

/** xem file Excel (chỉ xem); sửa thì tải về mở bằng Excel */
export default function BangXem({ data }: { data: ArrayBuffer }) {
  const [to, setTo] = useState<To[] | null>(null);
  const [i, setI] = useState(0);
  const [loi, setLoi] = useState('');
  useEffect(() => { let huy = false; setTo(null); setLoi(''); setI(0); doc(data).then(t => { if (!huy) setTo(t); }).catch(() => { if (!huy) setLoi('Không mở được bảng này. Cô tải về mở bằng Excel giúp em.'); }); return () => { huy = true; }; }, [data]);
  if (loi) return <p className="err">{loi}</p>;
  if (!to) return <p className="note">Đang mở bảng…</p>;
  const t = to[i];
  if (!t) return <p className="note">File Excel này không có dữ liệu.</p>;
  return (
    <div className="bx">
      {to.length > 1 && <div className="bx-to" role="tablist" aria-label="Các trang tính">{to.map((x, k) => <button key={k} role="tab" aria-selected={k === i} className={`seg ${k === i ? 'on' : ''}`} onClick={() => setI(k)}>{x.ten}</button>)}</div>}
      <div className="bx-cuon" tabIndex={0}>
        <table><tbody>{t.hang.map((r, k) => <tr key={k}>{r.map((o, j) => <td key={j} colSpan={o.span} rowSpan={o.row} className={`${o.dam ? 'b' : ''} ${o.giua ? 'g' : ''} ${o.chu.length > 40 ? 'w' : ''}`} style={o.nen && o.nen !== '#000000' ? { background: o.nen } : undefined}>{o.span > 5 ? <span className="bx-noi">{o.chu}</span> : o.chu}</td>)}</tr>)}</tbody></table>
      </div>
      {t.cat && <p className="note">Bảng dài, ở đây chỉ hiện phần đầu. Tải về để xem đủ.</p>}
    </div>
  );
}
