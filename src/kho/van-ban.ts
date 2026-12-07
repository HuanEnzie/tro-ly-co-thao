/**
 * Tạo file Word đơn giản từ chữ dạng gọn (trợ lý viết):
 *   markdown thường gặp: "# Tiêu đề" (giữa, đậm), "##/###" (đậm), "- " / "1. " (thụt theo cấp), "**đậm**", "*nghiêng*", "> trích", bảng "| a | b |".
 * A4 đứng, lề 2–2–3–2 cm, Times New Roman 14, giãn dòng 1.15.
 */
import JSZip from 'jszip';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function runs(s: string, boldAll = false, size?: number): string {
  // **đậm**, *nghiêng* / _nghiêng_, `mã` (bỏ dấu `), [chữ](link) → chữ
  const clean = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`([^`]+)`/g, '$1');
  const parts = clean.split(/(\*\*[^*]+\*\*|(?<![*\w])\*[^*\s][^*]*\*(?![*\w])|(?<![_\w])_[^_\s][^_]*_(?![_\w]))/g).filter(Boolean);
  return parts.map(p => {
    const b = boldAll || /^\*\*[^*]+\*\*$/.test(p);
    const it = !b && /^[*_][^*_].*[*_]$/.test(p) && p.length > 2;
    const t = b && /^\*\*/.test(p) ? p.slice(2, -2) : it ? p.slice(1, -1) : p;
    const rpr = (b ? '<w:b/>' : '') + (it ? '<w:i/>' : '') + (size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : '');
    return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  }).join('');
}

const para = (s: string, o: { center?: boolean; bold?: boolean; size?: number; left?: number } = {}) =>
  `<w:p><w:pPr>${o.left ? `<w:ind w:left="${o.left}"/>` : ''}<w:jc w:val="${o.center ? 'center' : 'both'}"/></w:pPr>${runs(s, o.bold, o.size)}</w:p>`;

function table(rows: string[][]): string {
  const n = Math.max(...rows.map(r => r.length));
  const w = Math.floor(9354 / n);
  const b = '<w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/>';
  const body = rows.map((r, i) => `<w:tr>${Array.from({ length: n }, (_, k) => {
    const lines = (r[k] ?? '').split(/\s*<br\s*\/?>\s*|\s+\/\s+/).filter((x, j, a) => x || a.length === 1);
    return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${lines.map(l => `<w:p><w:pPr><w:spacing w:after="0"/>${i === 0 ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs(l, i === 0)}</w:p>`).join('')}</w:tc>`;
  }).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${b}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + w + '"/>'.repeat(n)}</w:tblGrid>${body}</w:tbl><w:p/>`;
}

export function bodyXml(noiDung: string): string {
  const lines = noiDung.replace(/\r/g, '').split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trimEnd();
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        if (!cells.every(c => /^:?-{2,}:?$/.test(c))) rows.push(cells); // bỏ dòng |---|---|
        i++;
      }
      i--;
      if (rows.length) out.push(table(rows));
      continue;
    }
    if (/^\s*```/.test(l)) continue;                                   // bỏ dấu khối mã, giữ nội dung
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) continue;              // đường kẻ markdown
    if (/^#\s+/.test(l)) out.push(para(l.replace(/^#\s+/, ''), { center: true, bold: true, size: 30 }));
    else if (/^#{2,6}\s+/.test(l)) out.push(para(l.replace(/^#+\s+/, '').replace(/\s+#+\s*$/, ''), { bold: true }));
    else if (/^\s*[-*+•]\s+/.test(l)) {
      const lv = Math.floor((l.match(/^\s*/)![0].length) / 2);
      out.push(para(`${lv ? '+' : '-'} ${l.replace(/^\s*[-*+•]\s+/, '')}`, { left: lv * 567 }));
    } else if (/^\s*\d+[.)]\s+/.test(l)) {
      const lv = Math.floor((l.match(/^\s*/)![0].length) / 2);
      out.push(para(l.trim(), { left: lv * 567 }));
    } else if (/^\s*>\s?/.test(l)) out.push(para(`*${l.replace(/^\s*>\s?/, '')}*`, { left: 567 }));
    else if (!l.trim()) out.push('<w:p/>');
    else out.push(para(l));
  }
  return out.join('');
}

export async function taoVanBan(noiDung: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${bodyXml(noiDung)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'arraybuffer' });
}
