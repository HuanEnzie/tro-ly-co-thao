/**
 * Trang Slide: chọn tuần → hoạt động (hoặc loại tiết + tên đề tài) → dàn slide đề xuất → sửa chữ, chọn hình, bỏ/đổi thứ tự → tạo .pptx.
 * Trang này nạp lười; pptxgenjs chỉ nạp khi bấm “Tạo .pptx”.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { classify } from '../../engine/rules/structure';
import { weekFrame } from '../../compose/rules';
import { deXuatDan } from '../../slides/outline';
import { CHUA_CHON, type Deck, type LoaiTiet, type ResolvedAsset, type SlideSpec } from '../../slides/types';
import manifest from '../../../assets-slide/manifest.json';
import { deTaiGon, ngayCua, THU, thuHomNay, THU_TEN as THU_DU } from '../../khgd/lich';
import type { Program } from '../../engine/types';
import { khoang, useLich } from '../lich';
import { luuTaiLieu } from '../../kho/db';
import { Icon } from '../Icons';
import { kieuCuon } from '../lop';
import { thamSo } from '../router';
import { load, save } from '../storage';
import { useSession } from '../session';

type Muc = { id: string; chuDe: string; tenVi: string; trangThai: string; tep?: string };
const MUCS = (manifest.mucs as Muc[]).filter(m => (m.trangThai === 'da-ve' || m.trangThai === 'da-duyet') && m.tep);
const CHU_DE = [{ slug: 'chung', ten: 'Dùng chung' }, ...(manifest.chuDe as { slug: string; ten: string }[])];
// ảnh nạp lười: chỉ lấy địa chỉ khi cần
const URLS = import.meta.glob('/assets-slide/img/**/*.{png,webp}', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>;

const LOAI: [LoaiTiet, string][] = [
  ['KPKH', 'Khám phá khoa học (KPKH)'], ['KPXH', 'Khám phá xã hội (KPXH)'], ['LQVT', 'Làm quen với toán (LQVT)'], ['LQCC', 'Làm quen chữ cái (LQCC)'],
  ['THO', 'Thơ'], ['TRUYEN', 'Truyện'], ['AM-NHAC', 'Âm nhạc'], ['TAO-HINH', 'Tạo hình'], ['THE-DUC', 'Thể dục'], ['HOAT-DONG-GOC', 'Hoạt động góc'],
];
const TEMPLATE_VI: Record<string, string> = {
  'mo-dau': 'Mở đầu', 'thoa-thuan': 'Thỏa thuận chơi', 'gioi-thieu': 'Giới thiệu bài', 'quan-sat': 'Quan sát – đàm thoại', 'rung-chuong-vang': 'Rung chuông vàng',
  'ai-nhanh-hon': 'Ai nhanh hơn', 'ghep-doi': 'Ghép đôi', 'dem-noi-so-luong': 'Đếm và nối số lượng', 'tim-chu': 'Tìm chữ cái', 'tho-truyen': 'Thơ / truyện',
  'am-nhac': 'Âm nhạc', 'tao-hinh': 'Tạo hình', 'the-duc': 'Thể dục', goc: 'Hoạt động góc', 'qua-trinh-choi': 'Quá trình chơi', 'nhan-xet': 'Nhận xét – khen', 'ket-thuc': 'Kết thúc',
};
const FIELD_VI: Record<string, string> = {
  tenHoatDong: 'Tên hoạt động', loaiTiet: 'Loại tiết', chuDe: 'Chủ đề', lop: 'Lớp', giaoVien: 'Giáo viên', truong: 'Trường', donViChuQuan: 'Đơn vị chủ quản',
  tieuDe: 'Tiêu đề', phuDe: 'Phụ đề', cacDieu: 'Các điều (mỗi dòng một điều)', cauHoi: 'Câu hỏi', nhan: 'Nhãn', chu: 'Chữ', tu: 'Từ', tenBai: 'Tên bài', tacGia: 'Tác giả',
  loi: 'Lời bài hát (mỗi dòng một câu)', de: 'Đề bài', phan: 'Phần', noiDung: 'Nội dung', ten: 'Tên', hoatDong: 'Hoạt động (mỗi dòng một việc)', loiKhen: 'Lời khen (mỗi dòng một câu)',
  goc: 'Góc', cap: 'Cặp', trai: 'Bên trái', phai: 'Bên phải', nhom: 'Nhóm', cacTu: 'Từ', doan: 'Đoạn', cacBuoc: 'Bước', cacPhan: 'Phần', lua: 'Lựa chọn', dapAn: 'Đáp án',
  loiChao: 'Lời chào', loiCamOn: 'Lời cảm ơn', dapAnMo: 'Đáp án mở', ghiChu: 'Ghi chú cho cô',
};
const IMG_KEYS = new Set(['hinh', 'nen', 'nhanVat', 'trangTri', 'anhSanPham', 'tranhMau']);
const SKIP = new Set(['template', 'id', 'assets', 'music']);
const MUSIC_ID = 'nhac-co';

type Path = (string | number)[];
interface Field { path: Path; label: string; kind: 'text' | 'lines' | 'img' }

/** liệt kê các trường sửa được của một slide: chuỗi, mảng chuỗi (mỗi dòng một phần tử), ô hình */
function fieldsOf(spec: SlideSpec): Field[] {
  const out: Field[] = [];
  const walk = (v: unknown, path: Path, label: string) => {
    const key = String(path[path.length - 1] ?? '');
    if (typeof v === 'string') {
      const isImgKey = IMG_KEYS.has(typeof path[path.length - 1] === 'number' ? String(path[path.length - 2]) : key);
      out.push({ path, label, kind: isImgKey ? 'img' : 'text' });
    } else if (Array.isArray(v)) {
      if (v.every(x => typeof x === 'string')) {
        if (IMG_KEYS.has(key)) v.forEach((_, i) => out.push({ path: [...path, i], label: `${label} ${i + 1}`, kind: 'img' }));
        else out.push({ path, label: path.length > 1 ? label : (FIELD_VI[key] ?? label), kind: 'lines' });
      } else v.forEach((x, i) => walk(x, [...path, i], `${label} ${i + 1}`));
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) walk(x, [...path, k], label + ' – ' + (FIELD_VI[k] ?? (IMG_KEYS.has(k) ? 'Hình' : k)));
    }
  };
  for (const [k, x] of Object.entries(spec)) if (!SKIP.has(k)) walk(x, [k], FIELD_VI[k] ?? (IMG_KEYS.has(k) ? 'Hình' : k));
  return out;
}

function getIn(o: unknown, path: Path): unknown { return path.reduce<unknown>((a, k) => (a as Record<string | number, unknown>)?.[k], o); }
function setIn<T>(o: T, path: Path, val: unknown): T {
  if (!path.length) return val as T;
  const [k, ...rest] = path;
  const copy = (Array.isArray(o) ? [...o] : { ...(o as object) }) as Record<string | number, unknown>;
  copy[k] = setIn(copy[k], rest, val);
  return copy as T;
}

function titleOf(s: SlideSpec): string {
  const x = s as unknown as Record<string, unknown>;
  for (const k of ['tieuDe', 'tenBai', 'tenHoatDong', 'de', 'cauHoi', 'chu']) if (typeof x[k] === 'string' && x[k]) return String(x[k]);
  return '';
}

/** loại tiết đoán từ tên hoạt động trong chương trình */
function guessLoai(ten: string): LoaiTiet | null {
  const k = classify(ten);
  switch (k) {
    case 'the-duc': return 'THE-DUC';
    case 'truyen': return 'TRUYEN';
    case 'tho': return 'THO';
    case 'tao-hinh': return 'TAO-HINH';
    case 'am-nhac': return 'AM-NHAC';
    case 'lqvt': return 'LQVT';
    case 'lqcc': return 'LQCC';
    case 'goc': return 'HOAT-DONG-GOC';
    case 'kham-pha': return /kpxh|xã hội/i.test(ten) ? 'KPXH' : 'KPKH';
    default: return null;
  }
}

interface Activity { key: string; label: string; ten: string; deTai: string; loai: LoaiTiet | null }
const LOAI_GON: Record<string, LoaiTiet> = { 'Thể dục': 'THE-DUC', 'Âm nhạc': 'AM-NHAC', 'Tạo hình': 'TAO-HINH', 'Làm quen với toán': 'LQVT', 'Làm quen chữ cái': 'LQCC', 'Khám phá khoa học': 'KPKH', 'Khám phá xã hội': 'KPXH', 'Thơ': 'THO', 'Truyện': 'TRUYEN' };

async function imageSize(blob: Blob): Promise<{ w: number; h: number }> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
      im.onerror = () => rej(new Error('không đọc được hình'));
      im.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/[ .]+$/, '').trim() || 'slide';

/** dàn slide đang làm dở, giữ ở máy này: đổi trang, tải lại trang không mất chỗ đã sửa (nhạc thì phải chọn lại) */
interface Nhap { tuan: number; act: string; loai: LoaiTiet; deTai: string; chuDe: string; b: [string, string, string]; deck: Deck; sua: boolean }
const K_NHAP = 'tlct.slide';
/** tên đề tài của dàn (bỏ tên loại tiết đứng trước), kể cả khi cô đã đổi ô Tên đề tài mà chưa dựng lại */
const tenDan = (d: Deck) => d.title.replace(/^.*? – /, '');
const docNhap = (): Nhap | null => { const x = load<Nhap>(K_NHAP); return x?.deck?.slides?.length ? { ...x, deck: { ...x.deck, slides: x.deck.slides.map(s => ({ ...s, music: undefined })) } } : null; };

export default function SlidesPage() {
  const { program: dangNap } = useSession();
  const { ds, nay, loi: loiLich } = useLich();
  const [cu, setCu] = useState<Nhap | null>(docNhap);
  const [n0] = useState(() => (+thamSo('tuan') ? null : cu)); // vào thẳng trang: mở lại dàn đang làm; tới từ một ngày: chỉ nhắc
  const [tuan, setTuan] = useState<number>(() => +thamSo('tuan') || n0?.tuan || 0);
  const thuDau = useRef(+thamSo('thu') || 0);
  useEffect(() => { if (!tuan && nay) { thuDau.current = thuHomNay(nay) ?? 2; setTuan(nay.tuan); } }, [nay, tuan]);
  const t = ds.find(x => x.tuan === tuan);
  const [program, setProgram] = useState<Program | null>(null);
  useEffect(() => {
    if (!tuan) return;
    let huy = false;
    setProgram(null);
    import('../../agent/engines/soan-chu-de').then(m => m.chuongTrinhChoTuan(tuan, dangNap)).then(r => { if (!huy) setProgram(r.p); }).catch(() => undefined);
    return () => { huy = true; };
  }, [tuan, dangNap]);
  const [act, setAct] = useState(n0?.act ?? '');
  const [loai, setLoai] = useState<LoaiTiet>(n0?.loai ?? 'KPKH');
  const [deTai, setDeTai] = useState(n0?.deTai ?? '');
  const [chuDe, setChuDe] = useState(n0?.chuDe ?? '');
  const giuChuDe = useRef(!!n0);
  useEffect(() => { if (!t) return; if (giuChuDe.current) giuChuDe.current = false; else setChuDe(t.tenCd); }, [t]);
  const [b1, setB1] = useState(n0?.b[0] ?? ''); const [b2, setB2] = useState(n0?.b[1] ?? ''); const [b3, setB3] = useState(n0?.b[2] ?? '');
  const [deck, setDeck] = useState<Deck | null>(n0?.deck ?? null);
  const [sua, setSua] = useState(n0?.sua ?? false); // cô đã sửa tay trong dàn này
  const [vuaBo, setVuaBo] = useState<{ s: SlideSpec; i: number } | null>(null);
  const khungDan = useRef<HTMLElement>(null);
  useEffect(() => { if (deck) save(K_NHAP, { tuan, act, loai, deTai, chuDe, b: [b1, b2, b3], deck, sua } satisfies Nhap); }, [tuan, act, loai, deTai, chuDe, b1, b2, b3, deck, sua]);
  const moLai = () => {
    if (!cu) return;
    giuChuDe.current = cu.tuan !== tuan;
    setTuan(cu.tuan); setAct(cu.act); setLoai(cu.loai); setDeTai(cu.deTai); setChuDe(cu.chuDe); setB1(cu.b[0]); setB2(cu.b[1]); setB3(cu.b[2]); setDeck(cu.deck); setSua(cu.sua); setCu(null);
  };
  const [lib, setLib] = useState('all');
  const [music, setMusic] = useState<{ name: string; data: ArrayBuffer; mime: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [out, setOut] = useState<{ url: string; name: string; thieuHinh: string[]; thieuNhac: string[]; soSlide: number; toi: number; id?: string } | null>(null);
  const seq = useRef(Date.now());

  const acts = useMemo<Activity[]>(() => {
    if (!program || !t) return [];
    try {
      // file Chuẩn cho nhiều đề tài một ngày: mỗi lựa chọn là một dòng
      if (program.tuChuan) return THU.filter(x => ngayCua(t, x)).flatMap(x => {
        const g = deTaiGon(t.thu[x] ?? '');
        return [g.ten, ...g.khac].filter(Boolean).map((ten, i) => ({ key: `${x}-${i}`, label: `${THU_DU[x]}: ${g.loai ? `${g.loai}: ` : ''}${ten}`, ten, deTai: ten, loai: LOAI_GON[g.loai] ?? guessLoai(ten) }));
      });
      return weekFrame(program, tuan).days.flatMap(d => [d.sang, d.chieu].map(s => ({
        key: `${d.thu}-${s.buoi}`, label: `${d.thuTen} ${s.buoi}: ${s.ten}`, ten: s.ten, deTai: s.tenDeTai || s.ten, loai: guessLoai(s.ten),
      }))).filter(a => a.ten);
    } catch { return []; }
  }, [program, tuan, t]);

  // chọn hoạt động → điền loại tiết và tên đề tài (cô vẫn sửa được)

  const pickAct = (key: string) => {
    setAct(key);
    const a = acts.find(x => x.key === key);
    if (!a) return;
    setDeTai(a.deTai);
    if (a.loai) setLoai(a.loai);
  };

  // tới từ trang đầu với một ngày cụ thể: chọn sẵn tiết của ngày đó
  useEffect(() => { if (!thuDau.current || !acts.length) return; const a = acts.find(x => x.key.startsWith(`${thuDau.current}-`)); thuDau.current = 0; if (a) pickAct(a.key); }, [acts]); // eslint-disable-line react-hooks/exhaustive-deps

  const mucs = useMemo(() => MUCS.filter(m => lib === 'all' || m.chuDe === lib), [lib]);
  const nameOf = (id: string) => MUCS.find(m => m.id === id)?.tenVi ?? id;

  const dan = () => {
    setErr(''); setOut(null);
    if (!deTai.trim()) { setErr('Cô chọn một tiết trong tuần hoặc gõ tên đề tài trước nhé.'); return; }
    if (deck && sua && !window.confirm(`Dựng lại sẽ bỏ các chỗ cô đã sửa trong dàn slide “${tenDan(deck)}”. Dựng lại chứ?`)) return;
    const d = deXuatDan({ loaiTiet: loai, tenDeTai: deTai.trim(), chuDe: chuDe.trim(), buoc1: b1, buoc2: b2, buoc3: b3 });
    d.slides = d.slides.map(s => ({ ...s, id: `s${++seq.current}` }));
    setDeck(d); setSua(false); setVuaBo(null); setCu(null);
    window.setTimeout(() => khungDan.current?.scrollIntoView({ block: 'start', behavior: kieuCuon() })); // dàn nằm dưới biểu mẫu, ngoài màn hình
  };

  const edit = (i: number, f: (s: SlideSpec) => SlideSpec) => { setSua(true); setOut(null); setDeck(d => d && { ...d, slides: d.slides.map((s, k) => (k === i ? f(s) : s)) }); };
  const move = (i: number, dir: -1 | 1) => { setSua(true); setOut(null); setDeck(d => {
    if (!d || i + dir < 0 || i + dir >= d.slides.length) return d;
    const a = [...d.slides]; [a[i], a[i + dir]] = [a[i + dir], a[i]];
    return { ...d, slides: a };
  }); };
  const remove = (i: number) => { setSua(true); setOut(null); setVuaBo(deck ? { s: deck.slides[i], i } : null); setDeck(d => d && { ...d, slides: d.slides.filter((_, k) => k !== i) }); };
  const traLai = () => { if (vuaBo) setDeck(d => d && { ...d, slides: [...d.slides.slice(0, vuaBo.i), vuaBo.s, ...d.slides.slice(vuaBo.i)] }); setVuaBo(null); };

  const useMusic = (i: number, on: boolean) => edit(i, s => ({ ...s, music: on && music ? { id: MUSIC_ID, title: music.name } : undefined }));

  async function loadMusic(f: File | undefined) {
    if (!f) return;
    const m = { name: f.name, data: await f.arrayBuffer(), mime: f.type || 'audio/mpeg' };
    setMusic(m);
    // nhạc mới tải lên: gắn cho slide âm nhạc / quá trình chơi chưa có nhạc
    setDeck(d => d && { ...d, slides: d.slides.map(s => (!s.music && (s.template === 'am-nhac' || s.template === 'qua-trinh-choi') ? { ...s, music: { id: MUSIC_ID, title: m.name } } : s)) });
  }

  async function build() {
    if (!deck) return;
    setBusy(true); setErr(''); setOut(null);
    try {
      const { buildDeckWithReport } = await import('../../slides/build');
      const resolver = async (id: string): Promise<ResolvedAsset | null> => {
        if (id === MUSIC_ID) return music ? { data: music.data, w: 0, h: 0, mime: music.mime } : null;
        const m = MUCS.find(x => x.id === id);
        const load = m?.tep ? URLS['/assets-slide/' + m.tep] : undefined;
        if (!load) return null;
        const res = await fetch(await load());
        if (!res.ok) return null;
        const blob = await res.blob();
        const { w, h } = await imageSize(blob);
        return { data: await blob.arrayBuffer(), w, h, mime: blob.type || 'image/png' };
      };
      const r = await buildDeckWithReport(deck, resolver);
      const name = `${safeName(tenDan(deck) || deTai)}.pptx`;
      const url = URL.createObjectURL(new Blob([r.data], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      const kho = await luuTaiLieu(name, r.data as Uint8Array, 'soan').catch(() => null);
      setOut({ url, name, id: kho?.id, thieuHinh: r.thieuHinh, thieuNhac: r.thieuNhac, soSlide: r.soSlide, toi: r.slides.reduce((n, s) => n + s.toi, 0) });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const chuaChon = deck ? deck.slides.reduce((n, s) => n + JSON.stringify(s).split(CHUA_CHON).length - 1, 0) : 0;

  return (
    <div className="trang">
      <header className="trang-dau">
        <h1>Làm slide</h1>
        <p>Chọn tiết, em dựng dàn slide. Cô sửa chữ, chọn hình rồi tải file PowerPoint.</p>
      </header>

      {cu && !deck && <div className="bao"><span>Cô còn dàn slide “{tenDan(cu.deck)}” đang làm dở.</span><button className="btn nho" onClick={moLai}>Mở lại</button><button className="nut-o" onClick={() => setCu(null)} aria-label="Bỏ qua"><Icon id="dong" size={18} /></button></div>}
      {loiLich && <p className="err" role="alert">{loiLich}</p>}

      <section className="khoi">
        <h2>Tiết dạy</h2>
        <label className="field"><span>Tuần</span>
          <select value={tuan} onChange={e => { setTuan(+e.target.value); setAct(''); }}>{ds.map(w => <option key={w.tuan} value={w.tuan}>Tuần {w.tuan}: {w.nhanh} ({khoang(w)})</option>)}</select>
        </label>
        <label className="field">
          <span>Tiết trong tuần</span>
          <select value={act} onChange={e => pickAct(e.target.value)}>
            <option value="">Chọn tiết, hoặc gõ tên đề tài ở dưới</option>
            {acts.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Loại tiết</span>
          <select value={loai} onChange={e => setLoai(e.target.value as LoaiTiet)}>
            {LOAI.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="field"><span>Tên đề tài</span><input type="text" value={deTai} onChange={e => setDeTai(e.target.value)} placeholder="vd: Nghề nông" /></label>
        <label className="field"><span>Chủ đề</span><input type="text" value={chuDe} onChange={e => setChuDe(e.target.value)} /></label>
        <details>
          <summary className="link">Dán các bước HĐ 1, 2, 3 từ giáo án (không bắt buộc, để câu hỏi và trò chơi lấy đúng chữ của cô)</summary>
          <label className="field"><span>HĐ 1</span><textarea value={b1} onChange={e => setB1(e.target.value)} /></label>
          <label className="field"><span>HĐ 2</span><textarea value={b2} onChange={e => setB2(e.target.value)} /></label>
          <label className="field"><span>HĐ 3</span><textarea value={b3} onChange={e => setB3(e.target.value)} /></label>
        </details>
        <div className="hanh"><button className="btn primary" onClick={dan}>{deck ? 'Dựng lại dàn slide' : 'Dựng dàn slide'}</button></div>
        {err && !deck && <p className="err" role="alert">{err}</p>}
      </section>

      {deck && (
        <>
          <section className="khoi" ref={khungDan}>
            <div><h2>Dàn slide “{tenDan(deck)}”, {deck.slides.length} trang</h2>
            <p className="note">Bấm vào từng trang để sửa chữ, chọn hình. Chỗ cô sửa được giữ lại trên máy này.</p></div>
            <label className="field">
              <span>Lọc thư viện hình theo chủ đề ({MUCS.length} hình đã vẽ)</span>
              <select value={lib} onChange={e => setLib(e.target.value)}>
                <option value="all">Tất cả chủ đề</option>
                {CHU_DE.map(c => <option key={c.slug} value={c.slug}>{c.ten} ({MUCS.filter(m => m.chuDe === c.slug).length})</option>)}
              </select>
            </label>
            <label className="chon-nhac">
              <span className="btn">{music ? 'Đổi nhạc' : 'Chọn nhạc'}</span>
              <span className="note">{music ? music.name : 'File mp3 của cô, giữ trong trình duyệt, không tải đi đâu. Bỏ trống cũng được.'}</span>
              <input type="file" accept="audio/*" className="an-mat" onChange={e => { void loadMusic(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <ol className="deck">
              {deck.slides.map((s, i) => {
                const fields = fieldsOf(s);
                return (
                  <li key={s.id ?? i} className="slide-item">
                    <details>
                      <summary>
                        <span className="no">{i + 1}</span>
                        <span className="tname"><b>{TEMPLATE_VI[s.template] ?? s.template}</b>{titleOf(s) && <small>{titleOf(s)}</small>}</span>
                      </summary>
                      <div className="slide-form">
                        {fields.map(f => {
                          const v = getIn(s, f.path);
                          const id = `${s.id}-${f.path.join('.')}`;
                          if (f.kind === 'img') {
                            const cur = String(v);
                            return (
                              <label key={id} className="field"><span>{f.label}</span>
                                <select value={cur} onChange={e => edit(i, x => setIn(x, f.path, e.target.value))}>
                                  <option value={CHUA_CHON}>(chưa chọn hình)</option>
                                  {cur !== CHUA_CHON && !mucs.some(m => m.id === cur) && <option value={cur}>{nameOf(cur)}</option>}
                                  {mucs.map(m => <option key={m.id} value={m.id}>{m.tenVi}</option>)}
                                </select>
                              </label>
                            );
                          }
                          if (f.kind === 'lines') {
                            return (
                              <label key={id} className="field"><span>{f.label}</span>
                                <textarea value={(v as string[]).join('\n')} onChange={e => edit(i, x => setIn(x, f.path, e.target.value.split('\n')))} />
                              </label>
                            );
                          }
                          return (
                            <label key={id} className="field"><span>{f.label}</span>
                              <input type="text" value={String(v)} onChange={e => edit(i, x => setIn(x, f.path, e.target.value))} />
                            </label>
                          );
                        })}
                        <label className="check inline"><input type="checkbox" checked={!!s.music} disabled={!music} onChange={e => useMusic(i, e.target.checked)} /><span>Phát nhạc của cô ở slide này{music ? '' : ' (tải nhạc lên trước)'}</span></label>
                      </div>
                    </details>
                    <div className="slide-ops">
                      <button className="btn nho" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Đưa slide ${i + 1} lên`}>Lên</button>
                      <button className="btn nho" onClick={() => move(i, 1)} disabled={i === deck.slides.length - 1} aria-label={`Đưa slide ${i + 1} xuống`}>Xuống</button>
                      <button className="btn nho" onClick={() => remove(i)} aria-label={`Xóa slide ${i + 1}`}>Xoá</button>
                    </div>
                  </li>
                );
              })}
            </ol>
            {vuaBo && <div className="bao" role="status"><span>Đã bỏ trang {vuaBo.i + 1}: {TEMPLATE_VI[vuaBo.s.template] ?? vuaBo.s.template}.</span><button className="btn nho" onClick={traLai}><Icon id="lai" size={16} />Hoàn tác</button></div>}
            {chuaChon > 0 && <p className="note">Còn {chuaChon} ô hình chưa chọn: slide sẽ vẽ khung giữ chỗ “[chưa chọn hình]”, cô chèn hình sau trong PowerPoint.</p>}
          </section>

          <section className="khoi">
            <h2>Tải về</h2>
            <div className="hanh">
              <button className="btn primary" onClick={build} disabled={busy || !deck.slides.length}>{busy ? 'Đang dựng…' : 'Tải file PowerPoint'}</button>
            </div>
            {err && <p className="err" role="alert">{err}</p>}
            {out && (
              <>
                <p className="tot" role="status">Đã tải <a href={out.url} download={out.name}>{out.name}</a>: {out.soSlide} slide, {out.toi} lần bấm “tới”.{out.id ? ' Có cất một bản trong Tài liệu.' : ''}</p>
                {out.thieuHinh.length > 0 && <p className="note">Không lấy được hình: {out.thieuHinh.join(', ')} (đã vẽ khung giữ chỗ).</p>}
                {out.thieuNhac.length > 0 && <p className="note">Không lấy được nhạc: {out.thieuNhac.join(', ')} (slide đó không có nhạc).</p>}
                {!out.thieuHinh.length && !out.thieuNhac.length && <p className="note">Đủ hình và nhạc đã chọn.</p>}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
