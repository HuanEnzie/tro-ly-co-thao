/** Rút lịch cả năm từ src/data/khgd-nam.json thành bản gọn cho trang chủ (src/home/nam-hoc.json). Chạy: npx tsx scripts/nam-hoc-trang-chu.ts */
import { readFileSync, writeFileSync } from 'node:fs';
import { deTaiGon, dungLich, ngayCua, THU } from '../src/khgd/lich';

export function rutGon() {
  const j = JSON.parse(readFileSync('src/data/khgd-nam.json', 'utf8'));
  const ds = dungLich(j.d, j.ct);
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const cd = [...new Map(ds.map(t => [t.so, { so: t.so, ten: t.tenCd, tu: t.cdTu, den: t.cdDen }])).values()];
  const tuan = ds.map(t => ({
    t: t.tuan, c: t.so, n: t.nhanh, a: iso(t.tu), b: iso(t.den),
    // mỗi ngày: [lĩnh vực, loại tiết, đề tài]; null là ngày nghỉ
    h: THU.map(x => { if (!ngayCua(t, x)) return null; const d = deTaiGon(t.thu[x] ?? ''); return [d.lv ?? '', d.loai, d.ten]; }),
  }));
  return { cd, tuan };
}
if (process.argv[1]?.includes('nam-hoc-trang-chu')) {
  const r = rutGon();
  writeFileSync('src/home/nam-hoc.json', JSON.stringify(r) + '\n');
  const ngay = r.tuan.flatMap(t => t.h).filter(Boolean);
  console.log(r.tuan.length, 'tuần', ngay.length, 'ngày', ngay.filter(x => x![2]).length, 'có đề tài');
}
