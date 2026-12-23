/**
 * Hiển thị markdown AI hay trả (tiêu đề, đậm/nghiêng, danh sách lồng, bảng, trích dẫn, khối mã, đường kẻ, liên kết)
 * bằng phần tử React, không dùng innerHTML (an toàn với nội dung lạ).
 */
import { Fragment, ReactNode } from 'react';

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|#)[^)\s]+\)|~~[^~]+~~|(?<![*\w])\*[^*\s][^*]*\*(?![*\w])|(?<![_\w])_[^_\s][^_]*_(?![_\w]))/g;

export function inline(s: string): ReactNode[] {
  return s.split(INLINE).filter(Boolean).map((p, i) => {
    if (/^(\*\*|__).+(\*\*|__)$/.test(p)) return <b key={i}>{inline(p.slice(2, -2))}</b>;
    if (/^`[^`]+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>;
    if (/^~~.+~~$/.test(p)) return <s key={i}>{p.slice(2, -2)}</s>;
    const a = p.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (a) return <a key={i} href={a[2]} target={a[2].startsWith('#') ? undefined : '_blank'} rel="noopener noreferrer">{a[1]}</a>;
    if (/^[*_][^*_].*[*_]$/.test(p) && p.length > 2) return <i key={i}>{p.slice(1, -1)}</i>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

/** bỏ mã file nội bộ trợ lý lỡ nhắc tới, vd “(id: my0h82lqkjbm0)”, kể cả lúc chữ đang chạy dở */
export const boMa = (s: string) => s.replace(/\s*[([][*`]*(?:mã |file )?id[*`]*\s*:?\s*[*`]*[a-z0-9]{8,20}[*`]*[)\]]/gi, '').replace(/\s*[([][*`]*id[*`]*\s*:[\s*`a-z0-9]{0,24}$/i, '');

const BULLET = /^(\s*)([-*+•]|\d+[.)])\s+(.*)$/;
interface Li { text: string; ordered: boolean; kids: Li[] }

/** gom các dòng danh sách (theo độ thụt) thành cây */
function listTree(lines: string[]): Li[] {
  const root: Li[] = [];
  const stack: { indent: number; items: Li[] }[] = [{ indent: -1, items: root }];
  for (const l of lines) {
    const m = l.match(BULLET);
    if (!m) { const last = stack[stack.length - 1].items.at(-1); if (last) last.text += ` ${l.trim()}`; continue; }
    const indent = m[1].replace(/\t/g, '    ').length;
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) stack.pop();
    const item: Li = { text: m[3], ordered: /\d/.test(m[2]), kids: [] };
    const parent = stack[stack.length - 1];
    if (parent.indent >= 0 || stack.length === 1) parent.items.push(item);
    stack.push({ indent, items: item.kids });
  }
  return root;
}
function List({ items }: { items: Li[] }) {
  const Tag = items[0]?.ordered ? 'ol' : 'ul';
  return <Tag>{items.map((x, k) => <li key={k}>{inline(x.text)}{x.kids.length > 0 && <List items={x.kids} />}</li>)}</Tag>;
}

export default function Md({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*```/.test(l)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      out.push(<pre key={i} className="md-code"><code>{code.join('\n')}</code></pre>);
    } else if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows: string[][] = [];
      for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) {
        const c = lines[i].trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
        if (!c.every(x => /^:?-{2,}:?$/.test(x))) rows.push(c);
      }
      i--;
      out.push(<div key={i} className="md-tbl"><table><thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
        <tbody>{rows.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c.replace(/<br\s*\/?>/gi, ' / '))}</td>)}</tr>)}</tbody></table></div>);
    } else if (BULLET.test(l)) {
      const block: string[] = [];
      for (; i < lines.length && (BULLET.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && block.length)); i++) block.push(lines[i]);
      i--;
      out.push(<List key={i} items={listTree(block)} />);
    } else if (/^\s*>\s?/.test(l)) {
      const q: string[] = [];
      for (; i < lines.length && /^\s*>\s?/.test(lines[i]); i++) q.push(lines[i].replace(/^\s*>\s?/, ''));
      i--;
      out.push(<blockquote key={i}><Md text={q.join('\n')} /></blockquote>);
    } else if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) out.push(<hr key={i} />);
    else if (/^#{1,6}\s+/.test(l)) {
      const n = l.match(/^#+/)![0].length;
      const H = n <= 1 ? 'h2' : n === 2 ? 'h3' : 'h4';
      out.push(<H key={i}>{inline(l.replace(/^#+\s+/, '').replace(/\s+#+\s*$/, ''))}</H>);
    } else if (l.trim()) {
      // các dòng liền nhau gộp thành một đoạn, giữ xuống dòng
      const para: string[] = [l];
      for (i++; i < lines.length && lines[i].trim() && !/^\s*(```|\||[-*+•]\s|\d+[.)]\s|>|#{1,6}\s|-{3,}\s*$)/.test(lines[i]); i++) para.push(lines[i]);
      i--;
      out.push(<p key={i}>{para.map((x, k) => <Fragment key={k}>{k > 0 && <br />}{inline(x)}</Fragment>)}</p>);
    }
  }
  return <div className="md">{out}</div>;
}
