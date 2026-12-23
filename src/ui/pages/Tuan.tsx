import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { deTaiGon, LV_TEN, ngayCua, ngayGon, THU, THU_TEN, thuHomNay, type Thu, type TuanLich } from '../../khgd/lich';
import { useChat } from '../chat';
import { Icon } from '../Icons';
import { khoang, useLich } from '../lich';
import { go, moFile } from '../router';
import { useViec } from '../viec';

/** dải năm ngày: mỗi ngày một mảnh giấy thủ công, màu theo lĩnh vực của tiết sáng */
function Ngay({ t, thu, chon, onChon }: { t: TuanLich; thu: Thu; chon: boolean; onChon: () => void }) {
  const d = ngayCua(t, thu), x = deTaiGon(t.thu[thu] ?? '');
  const nay = thuHomNay(t) === thu;
  if (!d) return <div className="giay nghi"><span className="giay-in"><b>{THU_TEN[thu]}</b><span>Nghỉ</span></span></div>;
  return (
    <button type="button" className={`giay ${x.lv ?? ''} ${nay ? 'nay' : ''} ${chon ? 'chon' : ''}`} aria-pressed={chon} onClick={onChon}>
      <span className="giay-in">
        <span className="giay-ngay"><span><b>{THU_TEN[thu]}</b> {ngayGon(d)}</span>{nay && <em>Hôm nay</em>}</span>
        <span className="giay-loai">{x.loai || (x.lv ? LV_TEN[x.lv] : '')}</span>
        <span className="giay-ten">{x.ten || 'Chưa có đề tài'}</span>
      </span>
    </button>
  );
}

function ChiTietNgay({ t, thu, trongDai }: { t: TuanLich; thu: Thu; trongDai?: boolean }) {
  const { gui, busy } = useChat();
  const x = deTaiGon(t.thu[thu] ?? ''), d = ngayCua(t, thu)!;
  const ds = [x.ten, ...x.khac].filter(Boolean);
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [t.tuan, thu]);
  const ten = ds[i] ?? '', nhan = `${x.loai ? `${x.loai}: ` : ''}${ten}`;
  const ngay = `${THU_TEN[thu].toLowerCase()} (${ngayGon(d)}), tuần ${t.tuan}`;
  return (
    <section className={`ngay-ct ${x.lv ?? ''}`} aria-label={`${THU_TEN[thu]} ${ngayGon(d)}`}>
      {ds.length > 1 ? (
        <fieldset className="lua">
          <legend>{THU_TEN[thu]}: file Chuẩn cho chọn một trong {ds.length} đề tài</legend>
          {ds.map((s, k) => <label key={k} className={k === i ? 'on' : ''}><input type="radio" name="de-tai" checked={k === i} onChange={() => setI(k)} />{s}</label>)}
        </fieldset>
      ) : (!trongDai || !ten) && <p className="ngay-ten">{THU_TEN[thu]}: {nhan || 'chưa có đề tài trong file Chuẩn'}</p>}
      {ten && <div className="ngay-nut">
        <button className="btn primary" disabled={busy} onClick={() => gui({ text: `Soạn kế hoạch ngày ${ngay}. Tiết sáng: ${nhan}` })}>Soạn kế hoạch ngày này</button>
        <button className="btn" onClick={() => go('slide', `tuan=${t.tuan}&thu=${thu}`)}>Làm slide tiết này</button>
        <button className="btn" disabled={busy} onClick={() => gui({ text: `Gợi ý cách gây hứng thú, câu hỏi đàm thoại và 2 trò chơi cho tiết “${nhan}” (${ngay})` })}>Gợi ý câu hỏi, trò chơi</button>
      </div>}
    </section>
  );
}

function CanChuanBi() {
  const ds = useViec();
  const { gui, busy } = useChat();
  if (!ds?.length) return null;
  const thieu = ds.filter(v => !v.file).length;
  return (
    <section className="viec" aria-labelledby="viec-h">
      <h2 id="viec-h">{thieu ? `Cần chuẩn bị, còn ${thieu} việc` : 'Hồ sơ tuần tới đã đủ'}</h2>
      <ul>
        {ds.map(v => (
          <li key={v.id} className={v.file ? 'co' : ''}>
            <span className="viec-o" aria-hidden="true">{v.file && <Icon id="xong" size={18} />}</span>
            <span className="viec-chu"><b>{v.ten}</b><span>{v.file ? v.file.ten : v.phu}</span></span>
            {v.file
              ? <button className="btn nho" onClick={() => moFile(v.file!.id)} aria-label={`Mở ${v.file.ten}`}>Mở</button>
              : <button className="btn nho" disabled={busy} onClick={() => gui({ text: v.nho })} aria-label={v.nho}>Soạn</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** phần đầu trang Trợ lý khi chưa có việc nào: tuần đang học + hồ sơ còn thiếu */
export default function Tuan() {
  const { ds, nay, loi } = useLich();
  const [so, setSo] = useState<number | null>(null);
  const t = ds.find(x => x.tuan === so) ?? nay;
  const [chon, setChon] = useState<Thu | null>(null);
  // khung hẹp: việc của ngày nằm ngay dưới mảnh giấy vừa chọn, khỏi phải kéo xuống tìm
  const [hep, setHep] = useState(false);
  const ro = useRef<ResizeObserver | null>(null);
  const goc = useCallback((e: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!e) return;
    setHep(e.clientWidth < 720);
    ro.current = new ResizeObserver(() => setHep(e.clientWidth < 720));
    ro.current.observe(e);
  }, []);
  const dai = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!chon || !hep) return;
    dai.current?.querySelector('.ngay-ct')?.scrollIntoView({ block: 'nearest' });
    dai.current?.querySelector('.giay.chon')?.scrollIntoView({ block: 'nearest' });
  }, [chon, hep]);
  if (!t) return <div className="tuan-cho">{loi ? <p className="err">{loi}</p> : <p className="note" role="status">Đang mở lịch tuần…</p>}</div>;
  const thu = chon && ngayCua(t, chon) ? chon : thuHomNay(t) ?? THU.find(x => ngayCua(t, x))!;
  const doi = (n: number) => { setSo(n); setChon(null); };
  const k = ds.indexOf(t);
  return (
    <div className="tuan" ref={goc}>
      <header className="tuan-dau">
        <div>
          <h1><span className="tuan-so">Tuần {t.tuan}</span> {t.nhanh}</h1>
          <p>{khoang(t)}, chủ đề {t.tenCd} {`(tuần\u00a0${t.tuan - t.cdTu + 1}\u00a0trong\u00a0${t.cdDen - t.cdTu + 1})`}</p>
        </div>
        <div className="tuan-nut">
          {t !== nay && <button className="btn nho" onClick={() => doi(nay!.tuan)}>Về tuần này</button>}
          <span className="hai"><button className="nut-o" disabled={k <= 0} onClick={() => doi(ds[k - 1].tuan)} aria-label="Tuần trước"><Icon id="lui" /></button>
          <button className="nut-o" disabled={k >= ds.length - 1} onClick={() => doi(ds[k + 1].tuan)} aria-label="Tuần sau"><Icon id="toi" /></button></span>
        </div>
      </header>
      <div className="dai" role="group" aria-label="Năm ngày trong tuần" ref={dai}>
        {THU.map(x => <Fragment key={x}><Ngay t={t} thu={x} chon={x === thu} onChon={() => setChon(x)} />{hep && x === thu && <ChiTietNgay t={t} thu={thu} trongDai />}</Fragment>)}
      </div>
      {!hep && <ChiTietNgay t={t} thu={thu} />}
      <CanChuanBi />
    </div>
  );
}
