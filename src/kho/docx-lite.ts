/**
 * Viết file Word gọn (không cần thư viện ngoài JSZip): đoạn văn, bảng có ô gộp, khổ dọc / ngang.
 * Dùng cho văn bản trợ lý viết, Chương trình học, Kế hoạch giáo dục chủ đề.
 */
import JSZip from 'jszip';

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface ChuOpt { bold?: boolean; italic?: boolean; size?: number }
export const run = (t: string, o: ChuOpt = {}) => {
  const rpr = (o.bold ? '<w:b/>' : '') + (o.italic ? '<w:i/>' : '') + (o.size ? `<w:sz w:val="${o.size}"/><w:szCs w:val="${o.size}"/>` : '');
  return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
};

export interface DoanOpt extends ChuOpt { jc?: 'left' | 'center' | 'right' | 'both'; left?: number; after?: number; before?: number }
/** đoạn văn; text là chữ thường, hoặc xml các run nếu bắt đầu bằng "<w:r" */
export function doan(text: string, o: DoanOpt = {}): string {
  const ppr = `${o.before != null || o.after != null ? `<w:spacing${o.before != null ? ` w:before="${o.before}"` : ''}${o.after != null ? ` w:after="${o.after}"` : ''}/>` : ''}${o.left ? `<w:ind w:left="${o.left}"/>` : ''}<w:jc w:val="${o.jc ?? 'both'}"/>`;
  const body = text.startsWith('<w:r') ? text : text ? run(text, o) : '';
  return `<w:p><w:pPr>${ppr}${o.size ? `<w:rPr><w:sz w:val="${o.size}"/></w:rPr>` : ''}</w:pPr>${body}</w:p>`;
}

export interface O {
  /** mỗi phần tử là một đoạn trong ô (chữ thường hoặc xml đoạn "<w:p") */
  dong: string[];
  span?: number;
  vMerge?: 'restart' | 'continue';
  bold?: boolean;
  jc?: DoanOpt['jc'];
  vAlign?: 'top' | 'center';
  /** cỡ chữ (nửa điểm) */
  size?: number;
  /** tô chữ in đậm cho dòng nào khớp */
  dam?: RegExp;
}

export function bang(rows: O[][], widths: number[], o: { vien?: boolean; size?: number } = {}): string {
  const vien = o.vien !== false;
  const b = vien ? '<w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders>'
    : '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
  const total = widths.reduce((a, x) => a + x, 0);
  const body = rows.map(r => {
    let col = 0;
    return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map(c => {
      const span = c.span ?? 1;
      const w = widths.slice(col, col + span).reduce((a, x) => a + x, 0);
      col += span;
      const tcpr = `<w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${c.vMerge ? `<w:vMerge${c.vMerge === 'restart' ? ' w:val="restart"' : ''}/>` : ''}${c.vAlign ? `<w:vAlign w:val="${c.vAlign}"/>` : ''}`;
      const ps = (c.dong.length ? c.dong : ['']).map(l => l.startsWith('<w:p') ? l
        : doan(l, { bold: c.bold || (!!c.dam && c.dam.test(l)), jc: c.jc ?? 'left', after: 0, size: c.size ?? o.size }));
      return `<w:tc><w:tcPr>${tcpr}</w:tcPr>${ps.join('')}</w:tc>`;
    }).join('')}</w:tr>`;
  }).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="center"/>${b}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="85" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${body}</w:tbl>`;
}

export interface TrangOpt { ngang?: boolean; le?: { tren: number; phai: number; duoi: number; trai: number } }
/** khổ A4; ngang: rộng 16838 × cao 11906 */
export const KHO = { doc: { w: 11906, h: 16838 }, ngang: { w: 16838, h: 11906 } };

export async function goiDocx(body: string, o: TrangOpt = {}): Promise<ArrayBuffer> {
  const k = o.ngang ? KHO.ngang : KHO.doc;
  const le = o.le ?? (o.ngang ? { tren: 851, phai: 851, duoi: 851, trai: 1134 } : { tren: 1134, phai: 1134, duoi: 1134, trai: 1701 });
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="${k.w}" w:h="${k.h}"${o.ngang ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${le.tren}" w:right="${le.phai}" w:bottom="${le.duoi}" w:left="${le.trai}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'arraybuffer' });
}
