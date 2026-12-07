import { useState } from 'react';
import { href } from './router';

const toChat = (q: string) => `${href('tro-ly')}?q=${encodeURIComponent(q)}`;

/** ô “hỏi trợ lý” gắn ở các trang: gõ rồi Enter → sang trang Trợ lý với câu hỏi điền sẵn */
export default function Ask({ placeholder, chips = [] }: { placeholder: string; chips?: string[] }) {
  const [q, setQ] = useState('');
  return (
    <div className="stack ask-wrap" style={{ display: 'grid', gap: 8 }}>
      <form className="ask" onSubmit={e => { e.preventDefault(); if (q.trim()) window.location.hash = toChat(q.trim()); }}>
        <img className="ask-av" src={`${import.meta.env.BASE_URL}img/tro-ly-avatar-96.webp`} alt="" width={36} height={36} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} aria-label="Hỏi trợ lý AI" />
        <button className="btn primary sm" disabled={!q.trim()}>Hỏi trợ lý</button>
      </form>
      {chips.length > 0 && <div className="ask-chips">{chips.map(c => <a key={c} href={toChat(c)}>{c}</a>)}</div>}
    </div>
  );
}
