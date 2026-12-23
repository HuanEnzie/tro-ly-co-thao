import { ReactNode, useEffect, useRef, useState } from 'react';
import { useChat } from './chat';
import DocPanel from './DocPanel';
import { Icon } from './Icons';
import { useLop } from './lop';
import { go, href, NAV, navOf, RONG, RouteId, ROUTES, useMedia, useXem } from './router';

const ngayGon = (ms: number) => { const d = new Date(ms); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' }); };

/** danh sách việc đã nhờ trợ lý; mở lại thì đọc tiếp, nhờ tiếp được */
function ViecGanDay({ xong }: { xong: () => void }) {
  const c = useChat();
  const [hoi, setHoi] = useState('');
  if (!c.chats.length) return <p className="note gd-trong">Những việc cô nhờ sẽ nằm ở đây.</p>;
  return (
    <ul className="gd">
      {c.chats.map(x => (
        <li key={x.id} className={x.id === c.cur.id ? 'on' : ''}>
          {hoi === x.id ? <>
            <span className="gd-hoi">Xoá hẳn việc này?</span>
            <button className="btn nho" onClick={() => { void c.xoa(x.id); setHoi(''); }}>Xoá</button>
            <button className="btn nho" autoFocus onClick={() => setHoi('')}>Giữ</button>
          </> : <>
            <button className="gd-mo" disabled={c.busy && x.id !== c.cur.id} onClick={() => { c.mo(x.id); go('tro-ly'); xong(); }}><span>{x.tieuDe || 'Trò chuyện'}</span><em>{c.busy && x.id === c.cur.id ? 'đang làm' : ngayGon(x.ngay)}</em></button>
            <button className="gd-xoa" onClick={() => setHoi(x.id)} disabled={c.busy} aria-label={`Xoá việc ${x.tieuDe}`}><Icon id="dong" size={16} /></button>
          </>}
        </li>
      ))}
    </ul>
  );
}

/** khung ứng dụng: cột trái trên máy tính; thanh trên + ba mục ở đáy trên điện thoại */
export default function Shell({ route, children }: { route: RouteId; children: ReactNode }) {
  const c = useChat();
  const xem = useXem();
  const [mo, setMo] = useState(false);
  const main = useRef<HTMLElement>(null), ben = useRef<HTMLElement>(null);
  const rong = useMedia(RONG);
  useEffect(() => { setMo(false); main.current?.scrollTo(0, 0); }, [route]);

  // bàn phím điện thoại mở ra: khung co lại đúng phần còn nhìn thấy
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const on = () => {
      document.documentElement.style.setProperty('--cao', `${Math.round(v.height)}px`);
      const go = document.activeElement?.matches('textarea, input:not([type=radio]):not([type=checkbox]):not([type=file])') ?? false;
      document.documentElement.classList.toggle('ban-phim', go && window.innerWidth < 768 && v.height < window.screen.height * 0.72);
      if (v.offsetTop) window.scrollTo(0, 0);
    };
    on();
    v.addEventListener('resize', on);
    document.addEventListener('focusin', on); document.addEventListener('focusout', on);
    return () => { v.removeEventListener('resize', on); document.removeEventListener('focusin', on); document.removeEventListener('focusout', on); };
  }, []);
  useLop(mo, () => setMo(false));
  useEffect(() => {
    if (!mo) return;
    ben.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [mo]);

  const viecMoi = () => { c.moi(); setMo(false); if (route !== 'tro-ly') go('tro-ly'); };
  const nav = (cls: string) => NAV.map(id => (
    <a key={id} href={href(id)} className={`${cls} ${navOf(route) === id ? 'on' : ''}`} aria-current={navOf(route) === id ? 'page' : undefined}><Icon id={id as 'tro-ly'} /><span>{ROUTES.find(r => r.id === id)!.label}</span></a>
  ));

  return (
    <div className={`shell ${xem ? 'co-xem' : ''}`}>
      <aside className={`ben ${mo ? 'mo' : ''}`} ref={ben} tabIndex={-1} aria-label="Việc gần đây" inert={!!xem && !rong && !mo}>
        <a className="ben-ten" href={`${import.meta.env.BASE_URL}#trang-chu`} title="Về trang chủ"><img src={`${import.meta.env.BASE_URL}img/tro-ly-avatar-96.webp`} alt="" width={40} height={40} /><span><b>Trợ lý cô Thảo</b>Lớp 5T1, MN Võ Cường</span></a>
        <nav className="ben-nav" aria-label="Các mục chính">{nav('ben-muc')}</nav>
        <button className="btn ben-moi" onClick={viecMoi} disabled={c.busy}><Icon id="them" size={18} />Việc mới</button>
        <h2>Việc gần đây</h2>
        <ViecGanDay xong={() => setMo(false)} />
      </aside>
      {mo && <button className="man" aria-label="Đóng danh sách việc" onClick={() => setMo(false)} />}

      <div className="giua-khung" inert={mo || (!!xem && !rong)}>
        <header className="tren">
          {navOf(route) !== route ? <a className="nut-o" href={href('cong-cu')} aria-label="Về Công cụ"><Icon id="lui" /></a> : <button className="nut-o" onClick={() => setMo(true)} aria-label="Việc gần đây" aria-expanded={mo}><Icon id="gio" /></button>}
          <b className={route === 'tro-ly' ? '' : 'ten-trang'}>{route === 'tro-ly' ? c.cur.tieuDe || 'Trợ lý cô Thảo' : ROUTES.find(r => r.id === route)!.label}</b>
          {route === 'tro-ly' && c.cur.contents.length > 0 ? <button className="nut-o" onClick={viecMoi} disabled={c.busy} aria-label="Việc mới"><Icon id="them" /></button> : <span className="nut-o" />}
        </header>
        <main ref={main} className={`main ${route === 'tro-ly' ? 'main-tl' : ''}`} id="main">{children}</main>
        <nav className="day" aria-label="Các mục chính">{nav('day-muc')}</nav>
      </div>
      <DocPanel />
    </div>
  );
}
