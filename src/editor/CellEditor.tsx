/**
 * Xem trước + sửa tay theo ô. Bấm một ô ở bản xem trước (hoặc chọn từ danh sách) → khung sửa các đoạn của ô
 * (mỗi đoạn một ô nhập, thêm/xóa đoạn) → Lưu = ghi vào XML giữ nguyên định dạng (cell-edit.ts) rồi vẽ lại.
 * Điện thoại: khung sửa là bottom sheet. Nút tải bản sửa tay / mở bằng Word (tải file về).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DocPreview, { type CellRef, type PreviewFocus, type PreviewHighlight, type PreviewInfo } from './DocPreview';
import { applyTextEdits, editsFromItems, listCells, readDocumentXml, type ApplyReport, type EditableCell } from './cell-edit';
import { Icon } from '../ui/Icons';
import { luiXong, useLop } from '../ui/lop';
import { useMedia } from '../ui/router';
import { load, save as cat } from '../ui/storage';
import './editor.css';

export interface CellEditorProps {
  data: ArrayBuffer;
  fileName: string;
  /** gọi sau mỗi lần Lưu: file mới (ArrayBuffer) và tên đề nghị `<gốc> (sửa tay).docx` */
  onChange?: (data: ArrayBuffer, fileName: string, report: ApplyReport) => void | Promise<void>;
  highlights?: PreviewHighlight[];
  focus?: PreviewFocus | null;
  /** mở khung sửa của ô này từ bên ngoài (vd bấm vào một lỗi trong danh sách); đổi `nonce` để mở lại */
  openCell?: (CellRef & { nonce?: number }) | null;
  onReady?: (info: PreviewInfo) => void;
  /** ẩn thanh chọn ô / tải về (khung xem file đã có nút riêng) */
  gon?: boolean;
  /** tên riêng của bản đang mở: để giữ chữ cô gõ dở khi lỡ rời trang */
  khoa?: () => string;
}

interface Item { id: number; orig: number | null; text: string }
/** ô đang sửa dở (một ô một lúc), giữ ở máy này tới khi Lưu hoặc cô chọn bỏ */
interface Do { khoa: string; o: CellRef; goc: string; ds: { orig: number | null; text: string }[] }
const K_DO = 'tlct.oDangSua';
const cungO = (a: CellRef | null, b: CellRef | null) => !!a && !!b && a.tbl === b.tbl && a.row === b.row && a.cell === b.cell;

export const editedName = (name: string) => `${name.replace(/\.docx$/i, '').replace(/ \(sửa tay[^)]*\)$/, '')} (sửa tay).docx`;

function saveBlob(data: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function CellEditor({ data, fileName, onChange, highlights, focus, openCell, onReady, gon, khoa }: CellEditorProps) {
  const [current, setCurrent] = useState(data);
  const [cells, setCells] = useState<EditableCell[]>([]);
  const [sel, setSel] = useState<CellRef | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [yellow, setYellow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [modified, setModified] = useState(false);
  const nextId = useRef(1);
  const goc = useRef<HTMLDivElement>(null), phieu = useRef<HTMLElement>(null), dsRef = useRef<HTMLDivElement>(null);
  const cuaMinh = useRef(data); // bản do chính khung này vừa lưu: trang ngoài đưa lại thì không coi là file mới
  const [lui, setLui] = useState<ArrayBuffer[]>([]); // các bản trước mỗi lần Lưu, để Hoàn tác
  const khoaRef = useRef(khoa);
  khoaRef.current = khoa;
  const boDo = () => { if (load<Do>(K_DO)?.khoa === khoaRef.current?.()) cat(K_DO, null); };

  useEffect(() => {
    if (cuaMinh.current === data) return;
    cuaMinh.current = data;
    setCurrent(data); setSel(null); setModified(false); setMsg(''); setLui([]);
  }, [data]);
  useEffect(() => {
    let stale = false;
    readDocumentXml(current).then(xml => { if (!stale) setCells(listCells(xml)); }).catch(() => { if (!stale) setCells([]); });
    return () => { stale = true; };
  }, [current]);

  const cell = useMemo(() => sel ? cells.find(c => c.tbl === sel.tbl && c.row === sel.row && c.cell === sel.cell) ?? null : null, [cells, sel]);
  const origTexts = useMemo(() => cell?.paras.map(p => p.text) ?? [], [cell]);

  // mở ô: tới đúng dòng cô vừa bấm; đóng ô: con trỏ về lại ô đó trong file
  const chuot = useMedia('(pointer: fine)'), hep = useMedia('(max-width: 900px)');
  const [oNap, setONap] = useState<EditableCell | null>(null); // ô mà `items` đang chứa
  const [moTrong, setMoTrong] = useState<ReadonlySet<number>>(new Set()); // dòng trống (theo số dòng gốc) đang mở ra; còn lại gom thành một nút
  const dongDau = useRef<number | undefined>(undefined);
  const oCuoi = useRef('');
  useEffect(() => {
    if (!oNap) {
      const k = oCuoi.current; oCuoi.current = '';
      if (k) goc.current?.querySelector<HTMLElement>(`td[data-cell="${k}"]`)?.focus({ preventScroll: true });
      return;
    }
    oCuoi.current = `${oNap.tbl}/${oNap.row}/${oNap.cell}`;
    const i = oNap.paras.findIndex(p => p.docPara === dongDau.current);
    const l = dsRef.current, o = i >= 0 ? l?.querySelector<HTMLElement>(`textarea[data-dong="${i}"]`) : undefined;
    if (l && o) l.scrollTop += o.getBoundingClientRect().top - l.getBoundingClientRect().top - 12;
    if (o && chuot) o.focus({ preventScroll: true }); else phieu.current?.focus({ preventScroll: true });
  }, [oNap]); // eslint-disable-line react-hooks/exhaustive-deps

  // nạp danh sách đoạn khi mở ô (hoặc sau khi lưu); ô đang sửa dở lần trước thì lấy lại đúng chữ cô đã gõ
  useEffect(() => {
    setONap(cell);
    // bấm trúng một dòng trống thì mở sẵn cụm dòng trống đó
    const i0 = cell?.paras.findIndex(p => p.docPara === dongDau.current) ?? -1, mo = new Set<number>();
    if (cell && i0 >= 0) for (const b of [-1, 1]) for (let i = i0; cell.paras[i] && !cell.paras[i].text.trim(); i += b) mo.add(i);
    setMoTrong(mo);
    const d = cell && khoaRef.current ? load<Do>(K_DO) : null;
    const dung = d && d.khoa === khoaRef.current?.() && cungO(d.o, cell) && d.goc === JSON.stringify(cell!.paras.map(p => p.text)) ? d.ds : null;
    setItems(cell ? (dung ?? cell.paras.map((p, i) => ({ orig: i as number | null, text: p.text }))).map(x => ({ ...x, id: nextId.current++ })) : []);
  }, [cell]);
  const daTim = useRef(false);
  useEffect(() => {
    if (daTim.current || !cells.length) return;
    daTim.current = true;
    const d = khoaRef.current ? load<Do>(K_DO) : null;
    if (!d || d.khoa !== khoaRef.current?.()) return;
    const c = cells.find(x => cungO(x, d.o));
    if (c && d.goc === JSON.stringify(c.paras.map(p => p.text))) { setSel(d.o); setMsg('Em giữ lại chỗ cô đang sửa dở.'); }
  }, [cells]);

  const chuaLuu = useRef(false);

  const open = useCallback((c: CellRef, docPara?: number) => {
    if (chuaLuu.current) { if (!window.confirm('Bỏ các chỗ vừa sửa trong ô này?')) return; boDo(); }
    dongDau.current = docPara;
    setSel({ tbl: c.tbl, row: c.row, cell: c.cell }); setMsg('');
  }, []);
  useEffect(() => { if (openCell) open(openCell); }, [openCell, open]);

  const edits = useMemo(() => cell ? editsFromItems(cell, origTexts, items.map(i => ({ orig: i.orig, text: i.text }))) : [], [cell, origTexts, items]);
  const dirty = oNap === cell && edits.length > 0;
  useEffect(() => { chuaLuu.current = !!cell && dirty; }, [cell, dirty]);
  useEffect(() => {
    if (!cell || oNap !== cell || !khoaRef.current) return;
    if (!dirty) { const d = load<Do>(K_DO); if (d && d.khoa === khoaRef.current() && cungO(d.o, cell)) cat(K_DO, null); return; }
    cat(K_DO, { khoa: khoaRef.current(), o: { tbl: cell.tbl, row: cell.row, cell: cell.cell }, goc: JSON.stringify(origTexts), ds: items.map(({ orig, text }) => ({ orig, text })) } satisfies Do);
  }, [cell, oNap, dirty, items, origTexts]);

  const close = (): boolean => {
    if (dirty) { if (!window.confirm('Bỏ các chỗ vừa sửa trong ô này?')) return false; boDo(); }
    setSel(null);
    return true;
  };
  useLop(!!cell && hep, close);
  const dong = useRef(close); dong.current = close;
  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') dong.current(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [sel]);

  const save = async () => {
    if (!cell || !dirty) return;
    setBusy(true); setMsg('');
    try {
      const { data: out, report } = await applyTextEdits(current, edits, { highlight: yellow });
      const o = sel;
      if (gon) { setSel(null); await new Promise(r => setTimeout(r)); await luiXong(); }
      try { cuaMinh.current = out; await onChange?.(out, editedName(fileName), report); }
      catch (e) { cuaMinh.current = current; setSel(o); throw e; } // chữ cô gõ vẫn còn trong ô
      cat(K_DO, null);
      setLui(a => [...a.slice(-19), current]);
      setCurrent(out); setModified(true);
      setMsg(gon ? 'Đã lưu.' : `Đã lưu: sửa ${report.changedParas}, thêm ${report.inserted}, xóa ${report.removed} đoạn.`);
    } catch (e) { setMsg('Chưa lưu được: ' + (e as Error).message); }
    setBusy(false);
  };
  const hoanTac = async () => {
    const cu = lui[lui.length - 1];
    if (!cu || busy) return;
    setBusy(true); setMsg('');
    try {
      cuaMinh.current = cu;
      await onChange?.(cu, editedName(fileName), { changedParas: 0, inserted: 0, removed: 0 } as ApplyReport);
      setLui(a => a.slice(0, -1)); setCurrent(cu);
      setMsg('Đã trả lại như trước lần lưu vừa rồi.');
    } catch (e) { cuaMinh.current = current; setMsg('Chưa hoàn tác được: ' + (e as Error).message); }
    setBusy(false);
  };

  const setText = (id: number, text: string) => setItems(a => a.map(x => (x.id === id ? { ...x, text } : x)));
  const addAfter = (id: number | null) => setItems(a => {
    const n: Item = { id: nextId.current++, orig: null, text: '' };
    if (id === null) return [n, ...a];
    const i = a.findIndex(x => x.id === id);
    return [...a.slice(0, i + 1), n, ...a.slice(i + 1)];
  });
  const del = (id: number) => setItems(a => a.filter(x => x.id !== id));

  /** từ 3 dòng trống liền nhau (dòng căn hàng cô với trẻ) thì gom lại, khỏi phải kéo qua hàng chục khung trống */
  const nhom = useMemo(() => {
    const out: (Item & { i: number } | { gom: number[]; id: number })[] = [];
    for (let i = 0; i < items.length; i++) {
      const g: number[] = [];
      for (let k = i; k < items.length; k++) { const o = items[k].orig; if (o === null || items[k].text.trim() || origTexts[o]?.trim() || moTrong.has(o)) break; g.push(o); }
      if (g.length >= 3) { out.push({ gom: g, id: items[i].id }); i += g.length - 1; } else out.push({ ...items[i], i });
    }
    return out;
  }, [items, origTexts, moTrong]);

  const download = () => saveBlob(current, editedName(fileName));
  const toWord = () => { saveBlob(current, editedName(fileName)); setMsg('Đã tải file. Mở file vừa tải bằng Word để chỉnh định dạng; xong thì tải lên lại để soát.'); };

  return (
    <div className="ce-root" ref={goc}>
      {!gon && <div className="ce-bar">
        <label className="ce-pick">
          <span>Chọn ô để sửa</span>
          <select value={sel ? `${sel.tbl}/${sel.row}/${sel.cell}` : ''} onChange={e => { const [t, r, c] = e.target.value.split('/').map(Number); if (e.target.value) open({ tbl: t, row: r, cell: c }); }}>
            <option value="">— hoặc bấm thẳng vào ô trên bản xem trước —</option>
            {cells.map(c => (
              <option key={`${c.tbl}/${c.row}/${c.cell}`} value={`${c.tbl}/${c.row}/${c.cell}`}>
                {c.where} · {(c.paras.find(p => p.text.trim())?.text ?? '(trống)').slice(0, 40)}
              </option>
            ))}
          </select>
        </label>
        <label className="ce-check"><input type="checkbox" checked={yellow} onChange={e => setYellow(e.target.checked)} /> Tô vàng chỗ đã sửa</label>
        <button type="button" className="ce-btn" onClick={download} disabled={!modified} title={modified ? '' : 'Chưa có chỗ nào sửa tay'}>Tải bản sửa tay</button>
        <button type="button" className="ce-btn ce-ghost" onClick={toWord}>Mở bằng Word</button>
      </div>}
      {(msg || (busy && !cell) || lui.length > 0) && !cell && (
        <div className={`ce-msg ${/^Chưa/.test(msg) ? 'ce-hong' : ''}`}>
          <span role="status">{busy ? 'Đang lưu…' : msg || `Đã sửa tay ${lui.length} lần.`}</span>
          {lui.length > 0 && <button type="button" onClick={() => void hoanTac()} disabled={busy}><Icon id="lai" size={16} />Hoàn tác</button>}
        </div>
      )}

      <div className={`ce-main ${cell ? 'ce-has-sheet' : ''}`}>
        <DocPreview data={current} highlights={highlights} focus={focus} selectedCell={sel} onSelectCell={open} onReady={onReady} />

        {cell && (
          <>
            <div className="ce-scrim" onClick={close} />
            <section className="ce-sheet" role="dialog" aria-label={`Sửa ô ${cell.where}`} ref={phieu} tabIndex={-1}>
              <header>
                <div>
                  <strong>{cell.where}</strong>
                  <small>Mỗi khung là một dòng trong ô</small>
                </div>
                <button type="button" className="ce-x" onClick={close} aria-label="Đóng"><Icon id="dong" /></button>
              </header>
              {msg && <p className={`ce-msg ${/^Chưa/.test(msg) ? 'ce-hong' : ''}`} role="status">{msg}</p>}
              <div className="ce-list" ref={dsRef}>
                <button type="button" className="ce-add" onClick={() => addAfter(null)}>Thêm dòng ở đầu</button>
                {nhom.map(it => 'gom' in it ? (
                  <button key={`g${it.id}`} type="button" className="ce-gom" onClick={() => setMoTrong(a => new Set([...a, ...it.gom]))}>{it.gom.length} dòng trống để căn hàng<span>Mở ra</span></button>
                ) : (
                  <div key={it.id} className={`ce-item ${it.orig === null ? 'ce-new' : it.text !== origTexts[it.orig] ? 'ce-chg' : ''}`}>
                    <span className="ce-no">{it.i + 1}</span>
                    <textarea
                      data-dong={it.orig ?? undefined}
                      value={it.text}
                      rows={Math.max(1, Math.min(8, Math.ceil(it.text.length / 34) + it.text.split('\n').length - 1))}
                      placeholder="(dòng trống)"
                      onChange={e => setText(it.id, e.target.value)}
                      aria-label={`Dòng ${it.i + 1}`}
                      spellCheck
                      lang="vi"
                    />
                    <div className="ce-ops">
                      <button type="button" onClick={() => addAfter(it.id)} aria-label={`Thêm dòng sau dòng ${it.i + 1}`} title="Thêm dòng bên dưới"><Icon id="them" size={18} /></button>
                      <button type="button" onClick={() => del(it.id)} aria-label={`Xoá dòng ${it.i + 1}`} title="Xoá dòng"><Icon id="xoa" size={18} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <footer>
                <span className="ce-count">{dirty ? 'Có chỗ chưa lưu' : 'Chưa sửa gì'}</span>
                <button type="button" className="ce-btn ce-ghost" onClick={close}>Đóng</button>
                <button type="button" className="ce-btn" onClick={save} disabled={!dirty || busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
              </footer>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
