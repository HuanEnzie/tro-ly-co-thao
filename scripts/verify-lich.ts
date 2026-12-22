/**
 * Kiểm lịch cả năm, tuần hiện tại, việc cần chuẩn bị, soát theo chương trình dựng từ file Chuẩn, ngày ký khi soạn.
 * Chạy: npx tsx scripts/verify-lich.ts — phần soát/soạn cần tests/fixtures/*.docx.
 */
import { existsSync, readFileSync } from 'node:fs';
import m from '../src/data/khgd-nam.json';
import { ghepParts } from '../api/_lib/gemini';
import { compose } from '../src/compose/compose';
import { checkFile, readProgram } from '../src/engine/checker';
import { readDocx } from '../src/engine/docx';
import { deTaiGon, dungLich, ngayCua, THU, thuHomNay, tuanHienTai } from '../src/khgd/lich';
import { taoChuongTrinhHoc } from '../src/soan/chuong-trinh-hoc';
import { dsViec } from '../src/ui/viec';

let failed = 0;
const ok = (c: unknown, msg: string) => { if (!c) failed++; console.log(`${c ? '✔' : '✘'} ${msg}`); };
const { d, ct } = m as any;
const ds = dungLich(d, ct);
const ng = (y: number, mm: number, dd: number) => new Date(y, mm - 1, dd, 9);

ok(ds.length === 35, `đủ 35 tuần (${ds.length})`);
const thieu = ds.flatMap(t => THU.filter(x => ngayCua(t, x)).filter(x => { const g = deTaiGon(t.thu[x] ?? ''); return !g.lv || !g.ten; }).map(x => `${t.tuan}/${x}`));
ok(!thieu.length, `mọi ngày học nhận ra lĩnh vực và đề tài ${thieu.join(' ')}`);
for (const [n, t] of [[ng(2026, 12, 22), 16], [ng(2026, 12, 25), 16], [ng(2026, 12, 26), 17], [ng(2027, 1, 12), 19]] as const) ok(tuanHienTai(ds, n)?.tuan === t, `${n.toLocaleDateString('vi-VN')} là tuần ${t} (${tuanHienTai(ds, n)?.tuan})`);
ok(thuHomNay(ds[15], ng(2026, 12, 22)) === 3 && thuHomNay(ds[15], ng(2026, 12, 26)) === null, 'thứ của hôm nay');
ok(THU.filter(x => ngayCua(ds.find(t => +t.den - +t.tu < 4 * 864e5 - 1)!, x)).length < 5, 'tuần học ngắn có ngày nghỉ');

const f = (ten: string, kieu: any, tuan?: number, text = '') => ({ id: ten, ten, kieu, tuan, text, ngay: 1 }) as any;
const v = dsViec([f('a.docx', 'kh-tuan', 17), f('CHƯƠNG TRÌNH HỌC CĐ Thế giới thực vật – Tết và mùa xuân.docx', 'chuong-trinh')], ds[15], ds[16], ds, ng(2026, 12, 22));
ok(v.find(x => x.id === 'kt17')?.file && !v.find(x => x.id === 'kn17')?.file, 'việc tuần tới: có KH tuần 17, thiếu KH ngày 17');
ok(v.find(x => x.id === 'ct6')?.file && !v.find(x => x.id === 'kg6')?.file, 'việc chủ đề tới: có Chương trình học, thiếu KHGD');
ok(dsViec([], ds[16], ds[17], ds, ng(2026, 12, 26)).some(x => x.id === 'kt17'), 'cuối tuần: việc là của tuần sắp dạy');

const g = ghepParts([{ text: 'a' }, { text: 'b' }, { functionCall: { name: 'x', args: {} } }] as any);
ok(g.length === 2 && g[0].text === 'ab', 'ghép chữ chạy dần thành một đoạn');

const { laDanhSachTre, cheSo } = await import('../src/agent/rieng-tu');
ok(laDanhSachTre({ loai: 'xlsx', kieu: 'khac', text: 'STT | Họ và tên | Ngày sinh' }), 'danh sách lớp Excel: trợ lý không đọc');
ok(laDanhSachTre({ loai: 'docx', kieu: 'khac', text: 'Họ tên trẻ … Phụ huynh …' }), 'danh sách Word có phụ huynh: trợ lý không đọc');
ok(cheSo('Mẹ cháu 0912 345 678, CCCD 012345678901.') === 'Mẹ cháu [đã che số], CCCD [đã che số].', 'che số điện thoại, căn cước');
ok(cheSo('Từ 07/12/2026 đến 11/12/2026, 25–30 túi cát, ND 101') === 'Từ 07/12/2026 đến 11/12/2026, 25–30 túi cát, ND 101', 'không che nhầm ngày tháng');

async function prog(tuan: number) {
  const c = d.chuDe.find((x: any) => x.tuanTu <= tuan && tuan <= x.tuanDen);
  const lich = ct.tuan.filter((t: any) => t.tuan >= c.tuanTu && t.tuan <= c.tuanDen);
  const r = await taoChuongTrinhHoc({ truong: '', lop: '', tenChuDe: c.ten, namHoc: d.namHoc, coA: [], coB: [], ngayKy: c.tu, nguoiXayDung: '', hieuTruong: '', tuan: lich.map((l: any) => ({ lich: l, hoc: d.tuan.find((t: any) => t.tuan === l.tuan) })) } as any);
  const p = (await readProgram(r.docx))!; p.tuChuan = true; return p;
}
const fx = (n: string) => `tests/fixtures/${n}.docx`;
const ab = (n: string) => { const b = readFileSync(fx(n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
if (existsSync(fx('kh-tuan-t19'))) {
  const { trichChu } = await import('../src/kho/db');
  for (const n of ['kh-tuan-t19', 'kh-ngay-t14', 'kh-ngay-t12-chinh', 'chuong-trinh-nghe-nghiep']) { const t = await trichChu(`${n}.docx`, ab(n)); ok(!laDanhSachTre({ loai: 'docx', ...t }) && cheSo(t.text) === t.text, `${n}: giáo án vẫn đọc được, không che nhầm`); }
  for (const [n, t] of [['kh-tuan-t19', 19], ['kh-ngay-t14', 14], ['kh-ngay-t12-chinh', 12]] as const) {
    const r = await checkFile(n, readFileSync(fx(n)), await prog(t));
    ok(!r.issues.some(i => i.level === 'nang' && i.rule.startsWith('ct.')), `${n}: soát theo file Chuẩn không báo nhầm lỗi nặng`);
  }
  const p16 = await prog(16);
  for (const [loai, mau] of [['kh-ngay', 'kh-ngay-t14'], ['kh-tuan', 'kh-tuan-t19']] as const) {
    const r = await compose({ tuan: 16, loai, mau: ab(mau), thamKhao: [] } as any, p16);
    const chu = JSON.stringify(await readDocx(r.docx));
    ok(/ngày 14 tháng 12 năm 2026/.test(chu) && !/ngày (30 tháng 11|11 tháng 01)/.test(chu), `${loai} tuần 16: ngày ký 14/12, không còn ngày của file mẫu`);
  }
  const r = await compose({ tuan: 16, loai: 'kh-ngay', mau: ab('kh-ngay-t12-claude'), thamKhao: [] } as any, p16);
  ok(/ngày…/.test(JSON.stringify(await readDocx(r.docx))), 'mẫu để trống ngày ký thì giữ trống');
} else console.log('Thiếu tests/fixtures — bỏ qua phần soát, soạn.');
console.log(failed ? `${failed} mục hỏng` : 'Đạt hết'); process.exit(failed ? 1 : 0);
