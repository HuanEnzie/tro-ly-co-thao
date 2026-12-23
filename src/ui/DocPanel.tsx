/** Khung xem file: cạnh khung chat trên máy tính, toàn màn hình trên điện thoại. Bấm ô để sửa tay, bôi đen chữ để nhờ trợ lý sửa. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { capNhatNhap, laNhap, doiTen, layTaiLieu, luuTaiLieu, taiVe, type TaiLieu } from '../kho/db';
import { useChat } from './chat';
import FileIcon from './FileIcon';
import { Icon } from './Icons';
import { nutVuaBam, traConTro } from './lop';
import { dongFile, go, layChuY, moFile, RONG, useMedia, useRoute, useXem } from './router';
import { useSession } from './session';

const CellEditor = lazy(() => import('../editor/CellEditor'));
const BangXem = lazy(() => import('./BangXem'));

/** đoạn chữ đang bôi trong file và chỗ đặt nút */
function useBoi(goc: React.RefObject<HTMLElement | null>, bat: boolean) {
  const [b, setB] = useState<{ chu: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!bat) { setB(null); return; }
    let hen = 0;
    const tinh = () => {
      const s = window.getSelection(), g = goc.current;
      const chu = s?.toString().replace(/\t/g, ' ').replace(/\n{2,}/g, '\n').trim() ?? '';
      if (!s || !g || s.isCollapsed || chu.length < 2 || !s.anchorNode || !(s.anchorNode.parentElement?.closest('.dp-body') && g.contains(s.anchorNode))) { setB(null); return; }
      const rs = s.getRangeAt(0).getClientRects(), r = rs[rs.length - 1], k = g.getBoundingClientRect();
      if (!r) { setB(null); return; }
      setB({ chu: chu.slice(0, 2000), x: Math.min(Math.max(r.left + r.width / 2, k.left + 120), k.right - 120), y: Math.min(Math.max(r.bottom + 10, k.top + 60), k.bottom - 64) });
    };
    const on = () => { window.clearTimeout(hen); hen = window.setTimeout(tinh, 180); };
    document.addEventListener('selectionchange', on);
    const g = goc.current;
    g?.addEventListener('scroll', on, true);
    return () => { window.clearTimeout(hen); document.removeEventListener('selectionchange', on); g?.removeEventListener('scroll', on, true); };
  }, [goc, bat]);
  return b;
}

export default function DocPanel() {
  const id = useXem(), route = useRoute();
  const { setTrich, themKem, busy } = useChat();
  const { addBuffer } = useSession();
  const rong = useMedia(RONG), hep = useMedia('(max-width: 767px)');
  const [t, setT] = useState<TaiLieu | null>(null);
  const [mat, setMat] = useState(false);
  const [msg, setMsg] = useState('');
  const [doi, setDoi] = useState<string | null>(null); // đang gõ tên mới
  const vuaLuu = useRef(''); // id bản nháp do chính khung này vừa lưu: không vẽ lại từ đầu
  const khung = useRef<HTMLElement>(null);
  const chuot = useMedia('(pointer: fine)');
  const [dangSoat, setDangSoat] = useState(false);
  // che cả màn hình: đưa con trỏ vào khung, đóng thì trả về nút vừa bấm
  useEffect(() => {
    if (!id || rong) return;
    const truoc = nutVuaBam();
    khung.current?.focus({ preventScroll: true });
    return () => traConTro(truoc);
  }, [!!id, rong]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (id && id === vuaLuu.current) return;
    vuaLuu.current = '';
    setMat(false); setMsg(''); setDoi(null);
    if (!id) { setT(null); return; }
    let huy = false;
    layTaiLieu(id).then(x => { if (huy) return; setT(x ?? null); setMat(!x); }).catch(() => { if (!huy) setMat(true); });
    return () => { huy = true; };
  }, [id]);
  useEffect(() => {
    if (!id) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !rong && !document.querySelector('.ce-sheet')) dongFile(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [id, rong]);

  const boi = useBoi(khung, !!t && t.loai === 'docx');
  const data = t?.data;
  const tim = id ? layChuY(id) : undefined;
  const focus = useMemo(() => (tim ? { found: tim } : null), [tim]);

  // lần lưu đầu: tạo bản “(sửa tay)”; các lần sau ghi tiếp vào đúng bản đó
  const hien = useRef<TaiLieu | null>(null);
  useEffect(() => { hien.current = t; }, [t]);
  const luu = useCallback(async (d: ArrayBuffer, ten: string) => {
    const h = hien.current;
    if (!h) return;
    const moi = laNhap(h) ? await capNhatNhap(h.id, d, h.ngay) : await luuTaiLieu(ten, d, 'soat');
    hien.current = moi;
    setMsg(`Đã lưu vào “${moi.ten}”`);
    if (moi.id !== h.id) { vuaLuu.current = moi.id; moFile(moi.id, { thay: true }); }
  }, []);

  if (!id) return null;
  const ten = hien.current?.id === id ? hien.current.ten : t?.ten ?? '';
  const veChat = (h: TaiLieu) => { if (route !== 'tro-ly') { if (rong) moFile(h.id, { trang: 'tro-ly' }); else go('tro-ly'); } else if (!rong) dongFile(); };
  const nhoSua = () => {
    const h = hien.current ?? t;
    if (!boi || !h) return;
    setTrich({ ten: h.ten, id: h.id, chu: boi.chu });
    window.getSelection()?.removeAllRanges();
    veChat(h);
  };
  const nhoEm = () => { const h = hien.current ?? t; if (h) { themKem({ ten: h.ten, id: h.id }); veChat(h); } };
  const nut = t && <>
    {t.loai !== 'khac' && t.loai !== 'pptx' && <button className="btn nho" onClick={nhoEm}>Nhờ em</button>}
    {t.loai === 'docx' && <button className="btn nho" disabled={dangSoat} onClick={() => void soat()}>{dangSoat ? 'Đang soát…' : 'Soát lỗi'}</button>}
    <button className="btn nho primary" onClick={() => taiVe(hien.current ?? t)}><Icon id="taive" size={18} />Tải về</button>
  </>;
  const soat = async () => {
    const h = hien.current ?? t;
    if (!h) return;
    setDangSoat(true);
    try { await addBuffer(h.ten, h.data); } finally { setDangSoat(false); }
  };

  const xongTen = async () => {
    if (doi === null) return;
    try { const m = await doiTen(id, doi); hien.current = hien.current ? { ...hien.current, ten: m.ten } : m; setDoi(null); setMsg('Đã đổi tên'); }
    catch (e) { setMsg((e as Error).message); }
  };

  return (
    <aside className="khung-xem" ref={khung} tabIndex={-1} aria-label={`Xem file ${ten}`}>
      <header>
        {t && <FileIcon loai={t.loai} size={30} />}
        {doi === null
          ? <div className="xem-ten">{t ? <button className="doi-ten" onClick={() => { setMsg(''); setDoi(ten.replace(/\.[a-z0-9]+$/i, '')); }} title="Đổi tên file" aria-label={`Đổi tên ${ten}`}><b>{ten}</b><Icon id="cong-cu" size={16} /></button> : <b>{mat ? 'Không thấy file' : 'Đang mở…'}</b>}{msg && <span role="status">{msg}</span>}</div>
          : <form className="xem-ten sua-ten" onSubmit={e => { e.preventDefault(); void xongTen(); }}><input autoFocus value={doi} onChange={e => setDoi(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setDoi(null); setMsg(''); } }} aria-label="Tên file" /><button className="btn nho primary">Lưu tên</button>{msg && <span role="alert">{msg}</span>}</form>}
        {!hep && doi === null && nut}
        <button className="nut-o" onClick={dongFile} aria-label="Đóng file"><Icon id="dong" /></button>
      </header>
      <div className="xem-than">
        {mat && <p className="note">File này đã bị xoá khỏi Tài liệu, hoặc nằm ở máy khác.</p>}
        <Suspense fallback={<p className="note">Đang mở…</p>}>
          {t?.loai === 'docx' && data && <>
            <p className="xem-nhac">{chuot ? 'Bấm vào dòng cần sửa để sửa tay. Bôi đen đoạn chữ để nhờ em sửa.' : 'Chạm vào dòng cần sửa để sửa tay. Nhấn giữ vào chữ để chọn đoạn, rồi nhờ em sửa.'}</p>
            <CellEditor key={t.id} gon khoa={() => (hien.current ?? t).id} data={data} fileName={t.ten} focus={focus} onChange={luu} />
          </>}
          {t?.loai === 'xlsx' && data && <BangXem data={data} />}
        </Suspense>
        {t?.loai === 'pdf' && <Pdf t={t} />}
        {(t?.loai === 'khac' || t?.loai === 'pptx') && <p className="note">{t.loai === 'pptx' ? 'File PowerPoint, cô tải về rồi mở bằng PowerPoint.' : 'Em chưa xem được kiểu file này. Cô tải về để mở.'}</p>}
      </div>
      {hep && t && <footer>{nut}</footer>}
      {boi && <button className="nho-sua" style={{ left: boi.x, top: boi.y }} disabled={busy} onPointerDown={e => e.preventDefault()} onClick={nhoSua}>{busy ? 'Em đang bận việc khác' : 'Nhờ em sửa đoạn này'}</button>}
    </aside>
  );
}

function Pdf({ t }: { t: TaiLieu }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(new Blob([t.data], { type: 'application/pdf' })); setUrl(u); return () => URL.revokeObjectURL(u); }, [t]);
  const chuot = useMedia('(pointer: fine)');
  if (!url) return null;
  return chuot ? <iframe className="xem-pdf" src={url} title={t.ten} /> : <p><a className="btn primary" href={url} target="_blank" rel="noreferrer">Mở file PDF</a></p>;
}
