import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { countLevels, sortIssues } from '../../engine/checker';
import { Issue, KIND_LABEL } from '../../engine/types';
import FixPanel from '../review/FixPanel';
import IssueGroups from '../review/IssueGroups';
import { Icon } from '../Icons';
import { useLop } from '../lop';
import { useMedia } from '../router';
import { useSession } from '../session';
import { Item } from '../types';

const Preview = lazy(() => import('../review/EditablePreview'));

type Tab = 'can' | 'chinh-ta';

export default function Review() {
  const { items, activeId, setActiveId, addFiles, pickFiles, quota, passcode, setPasscode, runAi, removeItem, busy, loi, setLoi } = useSession();
  const [drag, setDrag] = useState(false);
  const it = items.find(x => x.id === activeId) ?? items[0] ?? null;
  const bao = <>
    {busy && <p className="note" role="status">Đang đọc và soát file…</p>}
    {loi && !busy && <div className="bao" role="alert"><span>{loi}</span><button className="nut-o" onClick={() => setLoi('')} aria-label="Đóng thông báo"><Icon id="dong" size={18} /></button></div>}
  </>;

  if (!it) return (
    <div className="trang"
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); void addFiles(e.dataTransfer.files); }}>
      <header className="trang-dau"><h1>Soát giáo án</h1><p>Em đối chiếu với chương trình, tìm lỗi rồi sửa sẵn vào một bản mới. File gốc giữ nguyên.</p></header>
      <section className={`bigdrop ${drag ? 'over' : ''}`} onClick={pickFiles} role="button" tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFiles(); } }}>
        <strong>{busy ? 'Đang đọc và soát…' : 'Chọn giáo án cần soát'}</strong>
        <span>File Word (.docx). Trên máy tính cô kéo thả vào đây cũng được.</span>
      </section>
      {bao}
    </div>
  );

  return (
    <div className="trang het"
      onDragOver={e => { e.preventDefault(); }}
      onDrop={e => { e.preventDefault(); void addFiles(e.dataTransfer.files); }}>
      {items.length > 1 && (
        <div className="filetabs" role="tablist" aria-label="Các file đang mở">
          {items.map(x => (
            <button key={x.id} role="tab" aria-selected={x.id === it.id} className={`seg ${x.id === it.id ? 'on' : ''}`} onClick={() => setActiveId(x.id)}>{x.name}</button>
          ))}
        </div>
      )}
      {bao}
      <Doc key={it.id} it={it} onMore={pickFiles} onRemove={() => removeItem(it.id)}
        ai={quota ? { ready: quota.ready, used: quota.used, limit: quota.limit, needPass: quota.passcode, passcode, setPasscode, run: () => runAi(it) } : null} />
    </div>
  );
}

interface AiCtl { ready: boolean; used: number; limit: number; needPass: boolean; passcode: string; setPasscode: (v: string) => void; run: () => void }

function Doc({ it, ai, onMore, onRemove }: { it: Item; ai: AiCtl | null; onMore: () => void; onRemove: () => void }) {
  const wide = useMedia('(min-width: 1000px)'); // cùng mốc với .work trong app.css
  const [mo, setMo] = useState(false);
  const [active, setActive] = useState<Issue | null>(null);
  const [pickN, setPickN] = useState(0);
  const khung = useRef<HTMLDivElement>(null);
  useLop(!wide && mo, () => setMo(false));
  useEffect(() => {
    if (wide || !mo) return;
    khung.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.ce-sheet')) setMo(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [wide, mo]);
  const pick = (i: Issue) => { setActive(i); setPickN(n => n + 1); if (!wide) setMo(true); };
  const all = useMemo(() => sortIssues([...it.report.issues, ...(it.ai?.issues ?? [])]), [it]);
  const c = countLevels(all);
  const can = all.filter(i => i.level !== 'chinh-ta');
  const ct = all.filter(i => i.level === 'chinh-ta');
  const [tab, setTab] = useState<Tab>(can.length ? 'can' : 'chinh-ta');
  const p = it.report.parsed;
  const preview = <Suspense fallback={<p className="note">Đang mở file…</p>}><Preview item={it} activeIssue={active} pickNonce={pickN} /></Suspense>;

  return (
    <>
      <header className="rhead">
        <div className="rname">
          <h1>{it.name}</h1>
          <p className="meta">{KIND_LABEL[p.kind]}{p.tuan ? `, tuần ${p.tuan}` : ''}{p.kind === 'kh-ngay' ? `, ${p.days.length} ngày` : ''}</p>
        </div>
        <div className="rbtns">
          {!wide && <button className="btn nho" onClick={() => { setActive(null); setMo(true); }}>Sửa tay</button>}
          <button className="btn nho" onClick={onMore}>Soát file khác</button>
          <button className="btn nho" onClick={onRemove}>Đóng file</button>
        </div>
      </header>

      <div className="verdict" role="status">
        <div className={`stat ${c.nang ? 'nang' : 'ok'}`}><b>{c.nang}</b><span>lỗi nặng</span></div>
        <div className={`stat ${c.xem ? 'xem' : 'ok'}`}><b>{c.xem}</b><span>cần cô xem</span></div>
        <div className="stat ct"><b>{c['chinh-ta']}</b><span>chính tả, trình bày</span></div>
      </div>

      <FixPanel item={it} />

      <div className="work">
        <section className="col-issues" aria-label="Danh sách lỗi">
          <div className="segbar" role="tablist">
            <button role="tab" aria-selected={tab === 'can'} className={`seg ${tab === 'can' ? 'on' : ''}`} onClick={() => setTab('can')}>Cần cô xem <em>{can.length}</em></button>
            <button role="tab" aria-selected={tab === 'chinh-ta'} className={`seg ${tab === 'chinh-ta' ? 'on' : ''}`} onClick={() => setTab('chinh-ta')}>Chính tả, trình bày <em>{ct.length}</em></button>
          </div>
          {(tab === 'can' ? can : ct).length > 0 && <p className="note">Bấm vào một lỗi để xem đúng chỗ đó trong file{wide ? ' bên cạnh' : ''}.</p>}
          {tab === 'can' && (can.length ? <IssueGroups issues={can} active={active} onPick={pick} /> : <p className="okline">Không có lỗi nội dung nào cần xem.</p>)}
          {tab === 'chinh-ta' && (ct.length ? <>
            <p className="note">Phần lớn các lỗi này máy đã sửa sẵn trong “Tải bản đã sửa”.</p>
            <IssueGroups issues={ct} active={active} onPick={pick} />
          </> : <p className="okline">Không có lỗi chính tả.</p>)}

          {ai && (
            <div className="aibox">
              <div>
                <b>Soát nội dung bằng AI</b>
                <p className="note">{ai.ready ? `Đọc mục đích, chuẩn bị, cách tiến hành. Hôm nay đã dùng ${ai.used}/${ai.limit} lượt.` : 'Chưa bật (máy chủ chưa cài khóa AI).'}</p>
                {it.aiError && <p className="err">{it.aiError}</p>}
              </div>
              {ai.needPass && ai.ready && !it.ai && <input className="pass" placeholder="Mã truy cập" value={ai.passcode} onChange={e => ai.setPasscode(e.target.value)} />}
              <button className="btn nho" onClick={ai.run} disabled={!ai.ready || it.aiBusy || !!it.ai}>
                {it.aiBusy ? 'Đang đọc…' : it.ai ? 'Đã soát' : 'Soát bằng AI'}
              </button>
            </div>
          )}
        </section>

        {wide && <aside className="col-prev">{preview}</aside>}
      </div>

      {!wide && mo && (
        <div className="khung-xem xem-soat" ref={khung} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Xem file ${it.name}`}>
          <header><div className="xem-ten"><b>{active ? active.message : it.name}</b>{active && <span className="xem-cho">{active.where}</span>}</div><button className="nut-o" onClick={() => setMo(false)} aria-label="Đóng file"><Icon id="dong" /></button></header>
          <div className="xem-than">{preview}</div>
        </div>
      )}
    </>
  );
}
