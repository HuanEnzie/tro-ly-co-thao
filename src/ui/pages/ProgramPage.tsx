import { deTaiGon, ngayCua, ngayGon, THU, THU_TEN } from '../../khgd/lich';
import { khoang, useLich } from '../lich';
import { useSession } from '../session';

/** Chương trình cả năm + chương trình chủ đề đang nạp để đối chiếu */
export default function ProgramPage() {
  const { program, pickProgram, veChuongTrinhGoc, loi } = useSession();
  const { ds, nay, loi: loiLich } = useLich();
  const cd = ds.filter((x, i) => ds.findIndex(y => y.so === x.so) === i);
  return (
    <div className="trang rong">
      <header className="trang-dau"><h1>Chương trình</h1><p>Em dùng bảng này để đối chiếu tên tiết, ngày, tuần khi soát và soạn.</p></header>
      <section className="khoi">
        <h2>Chương trình học đã duyệt</h2>
        <p>{program.chuDe || 'Chưa nạp'}{program.weeks.length > 0 && `, tuần ${program.weeks[0].tuan} đến ${program.weeks[program.weeks.length - 1].tuan}`}</p>
        <p className="note">Tuần nằm trong chương trình này thì em theo đúng bản đã duyệt. Tuần khác em theo file Chuẩn của tổ ở dưới.</p>
        <div className="hanh"><button className="btn" onClick={pickProgram}>Nạp chương trình chủ đề khác (.docx)</button>
          {veChuongTrinhGoc && <button className="btn" onClick={() => void veChuongTrinhGoc()}>Dùng lại bản cài sẵn</button>}</div>
        {loi ? <p className="err" role="alert">{loi}</p> : veChuongTrinhGoc && <p className="tot" role="status">Đang dùng chương trình cô nạp.</p>}
      </section>
      <section className="khoi">
        <h2>Cả năm theo file Chuẩn</h2>
        {!cd.length && <p className={loiLich ? 'err' : 'note'}>{loiLich || 'Đang mở kế hoạch năm…'}</p>}
        {cd.map(c => (
          <details key={c.so} className="cd" open={c.so === nay?.so}>
            <summary><b>{c.so}. {c.tenCd}</b><span>tuần {c.cdTu} đến {c.cdDen}</span></summary>
            {ds.filter(t => t.so === c.so).map(t => (
              <div key={t.tuan} className={`cd-tuan ${t === nay ? 'nay' : ''}`}>
                <h3>Tuần {t.tuan}: {t.nhanh} <span>{khoang(t)}</span></h3>
                <ul>{THU.map(x => { const d = ngayCua(t, x), g = deTaiGon(t.thu[x] ?? ''); return <li key={x} className={g.lv ?? ''}><b>{THU_TEN[x]}{d ? ` ${ngayGon(d)}` : ''}</b><span>{d ? [g.ten, ...g.khac].filter(Boolean).join(' / ') || 'Chưa có đề tài' : 'Nghỉ'}</span></li>; })}</ul>
              </div>
            ))}
          </details>
        ))}
      </section>
    </div>
  );
}
