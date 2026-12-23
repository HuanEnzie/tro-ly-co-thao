/**
 * Chạy công cụ của trợ lý NGAY TRONG TRÌNH DUYỆT (dữ liệu của cô không gửi lên máy chủ, chỉ gửi kết quả gọn cho AI).
 * Mỗi công cụ trả một object nhỏ; file tạo ra được lưu thành bản mới trong kho và trả { file: { id, ten } }.
 * Không bao giờ trả danh sách tên trẻ cho AI.
 */
import type { Program } from '../engine/types';
import type { KhgdData } from '../khgd/types';
import { fmtNgay, LINH_VUC_TEN } from '../khgd/types';
import { khop, KIEU_TEN, layTaiLieu, luuTaiLieu, tatCaChu, tatCaTaiLieu, type TaiLieu } from '../kho/db';
import { load, save } from '../ui/storage';
import { AGENT_FUNCTIONS, QUY_DINH_TO, TRANG, type ToolName } from './spec';
import { laDanhSachTre } from './rieng-tu';
import { goiSoanBai } from './api';

export interface ToolCtx {
  program: Program;
  passcode: string;
  /** báo tiến độ (vd "Đang soạn Thứ ba…") */
  onStatus?: (s: string) => void;
  signal?: AbortSignal;
}
type Args = Record<string, unknown>;
type Out = Record<string, unknown>;

/** sĩ số lớp 5T1 năm 2026–2027 */
const SI_SO = 30;
const K_DATA = 'tlct.khgd', K_TRE = 'tlct.dsTre', K_CFG = 'tlct.dgCfg';
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? +v : NaN);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const ngay = (ms: number) => new Date(ms).toLocaleDateString('vi-VN');
const PAGE = 15_000;
/** ngày trùng lễ / ngày nghỉ của một tuần, để trợ lý nêu ra cho cô quyết */
const ghiChuNgay = async (khoang: string, tuan: number): Promise<Out> => {
  const { khoangTuan, leTrongTuan, cauNhacLe, fmtUtc } = await import('../engine/lich-hoc');
  const k = khoangTuan(khoang, tuan);
  if (!k) return {};
  const ds = [...(k.lech ? [k.lech] : []), ...leTrongTuan(k).map(n => cauNhacLe(`Thứ ${n.thu}`, n.ngay, n.le))];
  return { ngay_hoc: `${fmtUtc(k.tu)} – ${fmtUtc(k.den)}`, ...(ds.length ? { can_co_quyet: ds } : {}) };
};

async function khgd(): Promise<KhgdData> {
  try { return await (await import('./engines/soan-chu-de')).duLieuNam(); } catch {
    throw new Error('Chưa có file Chuẩn KHGD của tổ (file Excel "…KHGD…"). Cô đính kèm file đó vào khung chat hoặc thả vào trang "Tài liệu" một lần là được.');
  }
}
const chuongTrinhTuan = async (tuan: number, ctx: ToolCtx) => (await import('./engines/soan-chu-de')).chuongTrinhChoTuan(tuan, ctx.program);

async function tim(a: Args): Promise<Out> {
  const q = str(a.tu_khoa);
  const all = await tatCaChu();
  const hits = all.map(t => ({ t, d: khop(t, q) })).filter(x => x.d > 0).sort((x, y) => y.d - x.d || y.t.ngay - x.t.ngay).slice(0, 20);
  return {
    tong_trong_kho: all.length,
    ket_qua: hits.map(({ t }) => ({ id: t.id, ten: t.ten, loai: KIEU_TEN[t.kieu] ?? t.kieu, tuan: t.tuan, ngay_luu: ngay(t.ngay), so_ky_tu: t.text.length })),
  };
}

async function doc(a: Args): Promise<Out> {
  const t = await layTaiLieu(str(a.id));
  if (!t) throw new Error('Không có tài liệu này trong kho (id sai). Dùng tim_tai_lieu để lấy id.');
  if (laDanhSachTre(t) && !t.kieu.startsWith('danh-gia')) return { ten: t.ten, ghi_chu: 'File có danh sách trẻ hoặc thông tin phụ huynh nên trợ lý không đọc. Muốn dùng danh sách này để lập bảng đánh giá thì gọi công cụ lập bảng, máy tự lấy tên ngay trên máy cô.' };
  if (t.kieu.startsWith('danh-gia')) {
    return { ten: t.ten, ghi_chu: 'Bảng đánh giá có tên trẻ nên trợ lý không đọc chi tiết. Muốn làm bảng bổ sung thì dùng tao_bang_bo_sung với id này.' };
  }
  if (!t.text) return { ten: t.ten, ghi_chu: t.loai === 'pdf' ? 'File PDF: trợ lý chưa đọc được chữ trong PDF.' : 'Không đọc được chữ trong file này.' };
  const from = Math.max(0, num(a.tu_ky_tu) || 0);
  const part = t.text.slice(from, from + PAGE);
  return { ten: t.ten, loai: KIEU_TEN[t.kieu] ?? t.kieu, tong_ky_tu: t.text.length, tu_ky_tu: from, con_tiep: from + PAGE < t.text.length ? from + PAGE : null, noi_dung: part };
}

async function keHoachNam(a: Args): Promise<Out> {
  const d = await khgd();
  const cd = num(a.chu_de), tu = num(a.tuan);
  const tomCd = (c: KhgdData['chuDe'][number]) => ({ so: c.so, ten: c.ten, tuan: `${c.tuanTu}–${c.tuanDen}`, so_tuan: c.soTuan, thoi_gian: `${fmtNgay(c.tu)} – ${fmtNgay(c.den)}` });
  const deTai = (t: KhgdData['tuan'][number]) => ({ tuan: t.tuan, thu_2: t.thu[2], thu_3: t.thu[3], thu_4: t.thu[4], thu_5: t.thu[5], thu_6: t.thu[6] });
  if (!isNaN(tu)) {
    const t = d.tuan.find(x => x.tuan === tu);
    if (!t) return { loi: `Không có tuần ${tu} trong kế hoạch năm (có tuần ${d.tuan[0]?.tuan}–${d.tuan[d.tuan.length - 1]?.tuan}).` };
    const c = d.chuDe.find(x => x.so === t.chuDe);
    return { chu_de: c ? tomCd(c) : t.chuDe, ...(await ghiChuNgay('', tu)), de_tai_gio_hoc_buoi_sang: deTai(t) };
  }
  if (!isNaN(cd)) {
    const c = d.chuDe.find(x => x.so === cd);
    if (!c) return { loi: `Không có chủ đề ${cd}.`, cac_chu_de: d.chuDe.map(tomCd) };
    return {
      chu_de: tomCd(c),
      cac_tuan: await (async () => {
        const ct = await (await import('./engines/soan-chu-de')).chiTietNam().catch(() => null);
        return d.tuan.filter(t => t.chuDe === cd).map(t => ({ nhanh: ct?.tuan.find(x => x.tuan === t.tuan)?.nhanh ?? '', ...deTai(t) }));
      })(),
      noi_dung_danh_gia: c.nd.map(n => ({ nd: n, cau: d.nd[n]?.ten ?? '(không thấy câu ND)', linh_vuc: d.nd[n]?.linhVuc ? LINH_VUC_TEN[d.nd[n].linhVuc!] : '' })),
      lech_trong_file_chuan: d.lech.filter(l => c.nd.some(n => new RegExp(`ND\\s*${n}\\b`).test(l.chiTiet))).map(l => l.chiTiet),
    };
  }
  return { file_chuan: d.tenFile, nam_hoc: d.namHoc, cac_chu_de: d.chuDe.map(tomCd), so_lech_can_xem: d.lech.length };
}

/** KH ngày của tuần đó cô đang có trong kho: tên bài và các dòng nói về trò chơi, chép nguyên văn */
async function khNgayTrongKho(tuan: number): Promise<Out> {
  const t = (await tatCaTaiLieu()).filter(x => x.loai === 'docx' && x.kieu === 'kh-ngay' && x.tuan === tuan).sort((x, y) => y.ngay - x.ngay)[0];
  if (!t) return {};
  const [{ readDocx }, { checkDoc }] = await Promise.all([import('../engine/docx'), import('../engine/checker')]);
  const days = checkDoc(t.ten, await readDocx(t.data), null).parsed.days;
  const buoi = (s: (typeof days)[number]['sang']) => s.ten ? { bai: s.ten, tro_choi: s.co.filter(l => /trò chơi|T\/?C\s*\d|TCVĐ|TCDG/i.test(l) && /[“"]|:\s*\S/.test(l)).slice(0, 4).map(l => l.trim().slice(0, 160)) } : undefined;
  return { kh_ngay_trong_kho: { id: t.id, ten: t.ten, cac_ngay: days.map(d => ({ thu: d.thu, ngay: d.ngay, ...(d.nghi ? { nghi: d.nghi } : { sang: buoi(d.sang), chieu: buoi(d.chieu) }) })) } };
}

async function chuongTrinh(a: Args, ctx: ToolCtx): Promise<Out> {
  const tu = num(a.tuan);
  let p = ctx.program, nguon = 'chương trình đang nạp';
  if (!isNaN(tu) && !p.weeks.some(w => w.tuan === tu)) {
    // báo đúng lý do (thường là kho chưa có file Chuẩn), không báo chung chung "chương trình đang nạp không có tuần"
    try { const r = await chuongTrinhTuan(tu, ctx); p = r.p; nguon = r.nguon; } catch (e) { return { loi: (e as Error).message, trang: { id: 'thu-vien', ten: 'Tài liệu' } }; }
  }
  if (isNaN(tu)) return { chu_de: p.chuDe, cac_tuan: p.weeks.map(w => ({ tuan: w.tuan, nhanh: w.nhanh, thoi_gian: w.khoang.replace(/[()]/g, '').trim() })) };
  const w = p.weeks.find(x => x.tuan === tu);
  if (!w) return { loi: `Chương trình đang nạp (${p.chuDe}) không có tuần ${tu}; chỉ có tuần ${p.weeks.map(x => x.tuan).join(', ')}. Cô nạp chương trình chủ đề mới ở trang "Chương trình".` };
  return { nguon, chu_de: p.chuDe, tuan: w.tuan, nhanh: w.nhanh, thoi_gian: w.khoang.replace(/[()]/g, '').trim(), ...(await ghiChuNgay(w.khoang, w.tuan)), cac_ngay: Object.fromEntries(Object.entries(w.days).map(([k, v]) => [`thu_${k}`, v])), ...(await khNgayTrongKho(tu)) };
}

/** sửa chữ theo lời cô, ra bản mới "(đã sửa)" */
async function suaNoiDung(a: Args): Promise<Out> {
  const t = await layTaiLieu(str(a.id));
  if (!t) throw new Error('Không có tài liệu này trong kho.');
  if (t.loai !== 'docx') return { loi: 'Chỉ sửa được chữ trong file Word (.docx).' };
  const ds = (Array.isArray(a.sua) ? (a.sua as Args[]) : []).map(x => ({ tim: str(x.tim), thay: str(x.thay), o: str(x.o) || undefined, tatCa: x.tat_ca === true }));
  if (!ds.length) return { loi: 'Chưa nói sửa chỗ nào.' };
  const { suaChac } = await import('./sua-chac');
  const r = await suaChac(t.data, ds);
  const duoc = r.kq.filter(k => k.soCho), hong = r.kq.filter(k => !k.soCho).map(k => ({ tim: k.tim, loi: k.loi, ...(k.cho.length ? { cac_cho: [...new Set(k.cho)].slice(0, 10) } : {}), ...(k.ganNhat && !laDanhSachTre(t) ? { doan_giong_nhat: k.ganNhat } : {}) }));
  if (!duoc.length) return { loi: 'Chưa sửa được chỗ nào.', khong_sua: hong };
  let data: ArrayBuffer | Uint8Array = r.data, hang: string[] = [];
  if (t.kieu === 'kh-ngay') { // chữ dài ngắn khác đi thì căn lại hàng cô – trẻ
    try {
      const { realignDocx } = await import('../engine/align');
      const x = await realignDocx(t.data, r.data);
      data = x.data; hang = x.unresolved;
    } catch { /* bảng lạ: giữ bản vừa sửa */ }
  }
  const goc = t.ten.replace(/\.docx$/i, '').replace(/(\s*\((đã sửa|sửa tay)\))?(\s*-v\d+)?$/, '');
  const f = await luuTaiLieu(`${goc} (đã sửa).docx`, data, 'soat');
  return {
    file: { id: f.id, ten: f.ten }, sua_tu: t.ten,
    da_sua: duoc.map(k => ({ tim: k.tim, so_cho: k.soCho, cho: [...new Set(k.cho)].slice(0, 6) })),
    ...(hong.length ? { khong_sua: hong } : {}),
    ...(hang.length ? { can_co_xem: `Cột cô và cột trẻ đổi số dòng ở: ${hang.slice(0, 4).join('; ')} — cô xem lại cho thẳng hàng.` } : {}),
    ghi_chu: 'Chữ mới được tô vàng để cô dễ nhìn.',
  };
}

async function soat(a: Args, ctx: ToolCtx): Promise<Out> {
  const t = await layTaiLieu(str(a.id));
  if (!t) throw new Error('Không có tài liệu này trong kho.');
  if (t.loai !== 'docx') return { loi: 'Chỉ soát được file Word (.docx).' };
  if (laDanhSachTre(t)) return { loi: 'File này là danh sách trẻ / phụ huynh, không phải giáo án nên em không soát.' };
  const { soatFile } = await import('./soat-tuan');
  const r = await soatFile(t.ten, t.data, ctx.program);
  return {
    ten: t.ten,
    loai: KIEU_TEN[r.parsed.kind] ?? r.parsed.kind,
    so_loi: { nang: r.counts.nang, can_xem: r.counts.xem, chinh_ta: r.counts['chinh-ta'] },
    loi_chinh: r.issues.slice(0, 25).map(i => ({ muc: i.level, cho: i.where, loi: i.message, chu_goc: i.found, sua: i.fix })),
    goi_y: 'Sửa tự động được (chính tả, dấu câu, đánh số, căn hàng) bằng công cụ sua_giao_an; lỗi nội dung chuyên môn thì cô quyết.',
  };
}

async function sua(a: Args, ctx: ToolCtx): Promise<Out> {
  const t = await layTaiLieu(str(a.id));
  if (!t) throw new Error('Không có tài liệu này trong kho.');
  if (t.loai !== 'docx') return { loi: 'Chỉ sửa được file Word (.docx).' };
  if (laDanhSachTre(t)) return { loi: 'File này là danh sách trẻ / phụ huynh, không phải giáo án nên em không tự sửa.' };
  const { soatFile } = await import('./soat-tuan');
  const truoc = await soatFile(t.ten, t.data, ctx.program);
  const khNgay = truoc.parsed.kind === 'kh-ngay';
  const { runFixChain } = await import('../ui/fixchain');
  const r = await runFixChain(t.data, { hdSpace: khNgay, align: khNgay });
  const f = await luuTaiLieu(t.ten.replace(/\.docx$/i, ' (đã sửa).docx'), r.data, 'soat');
  const sau = await soatFile(f.ten, f.data, ctx.program);
  return {
    file: { id: f.id, ten: f.ten },
    da_sua: r.changes.length,
    vi_du_da_sua: r.changes.slice(0, 8).map(c => `"${c.before}" → "${c.after}"`),
    ...(r.align ? { can_hang_co_tre: r.align.changed } : {}),
    can_co_quyet: sau.issues.filter(i => i.level !== 'chinh-ta').slice(0, 15).map(i => `${i.where}: ${i.message}${i.fix ? ` (gợi ý: ${i.fix})` : ''}`),
    con_chinh_ta_chua_sua: sau.counts['chinh-ta'],
  };
}

/** 4 khối cả tuần AI viết cho KH tuần: mỗi khối là các dòng "1. Nội dung", "- …", "2. Mục đích yêu cầu"… */
function khoiTuan(v: unknown): import('../compose/fill').WeekBlocks | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const lines = (x: unknown) => {
    const arr = (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? [x] : []).flatMap(l => l.split(/\r?\n|\\n/)).map(l => l.trim()).filter(Boolean);
    return arr.length >= 4 && arr.some(l => /^1\.\s/.test(l)) ? arr : undefined;
  };
  const b = { donTre: lines(o.don_tre), theDucSang: lines(o.the_duc_sang), ngoaiTroi: lines(o.ngoai_troi), goc: lines(o.goc) };
  if (!Object.values(b).some(Boolean)) return undefined;
  return Object.fromEntries(Object.entries(b).filter(([, x]) => x)) as import('../compose/fill').WeekBlocks;
}

async function soan(a: Args, ctx: ToolCtx): Promise<Out> {
  const loai = str(a.loai) === 'kh-tuan' ? 'kh-tuan' : 'kh-ngay';
  const tuan = num(a.tuan);
  if (isNaN(tuan)) return { loi: 'Cô cho em biết soạn tuần mấy ạ.' };
  // tuần ngoài chương trình đang nạp: lấy Chương trình học trong kho, hoặc tự dựng từ file Chuẩn
  const ctTuan = await chuongTrinhTuan(tuan, ctx);
  const p = ctTuan.p;
  const docs = (await tatCaTaiLieu()).filter(t => t.loai === 'docx');
  const cung = docs.filter(t => t.kieu === loai).sort((x, y) => Math.abs((x.tuan ?? 0) - (tuan - 1)) - Math.abs((y.tuan ?? 0) - (tuan - 1)) || y.ngay - x.ngay);
  let mau: Pick<TaiLieu, 'id' | 'ten' | 'data' | 'kieu'> | undefined = cung[0];
  let mauSan = false;
  if (!mau) {
    // kho trống: dùng mẫu dựng sẵn theo khuôn của tổ (không có tên người)
    const res = await fetch(`${import.meta.env.BASE_URL}mau/${loai}.docx`);
    if (res.ok) { mau = { id: '', ten: `mẫu ${loai === 'kh-ngay' ? 'KH ngày' : 'KH tuần'} dựng sẵn của trợ lý`, data: await res.arrayBuffer(), kieu: loai }; mauSan = true; }
  }
  if (!mau) return { loi: `Kho chưa có ${loai === 'kh-ngay' ? 'kế hoạch ngày' : 'kế hoạch tuần'} nào để làm mẫu. Cô tải lên bản đã duyệt của tuần trước (nút đính kèm hoặc trang "Tài liệu").`, trang: { id: 'thu-vien', ten: 'Tài liệu' } };
  const thamKhao = docs.filter(t => t.kieu === 'kh-ngay' && t.id !== mau!.id).slice(0, 20);
  const thu = Array.isArray(a.thu) ? (a.thu as unknown[]).map(num).filter(x => x >= 2 && x <= 6) as (2 | 3 | 4 | 5 | 6)[] : [];
  const dungAi = a.dung_ai !== false;
  const { compose } = await import('../compose/compose');
  let dem = 0;
  const r = await compose(
    { tuan, loai, ngay: loai === 'kh-ngay' && thu.length ? thu : undefined, mau: mau.data, thamKhao: [mau, ...thamKhao].filter(t => t.kieu === 'kh-ngay').map(t => t.data) },
    p,
    {
      tenThamKhao: [mau, ...thamKhao].filter(t => t.kieu === 'kh-ngay').map(t => t.ten),
      generate: dungAi ? async req => { ctx.onStatus?.(`AI đang soạn hoạt động ${++dem}…`); return goiSoanBai(req.user, ctx.passcode, ctx.signal); } : undefined,
      khoiTuan: loai === 'kh-tuan' ? khoiTuan(a.khoi_tuan) : undefined,
    },
  );
  const ten = `KH ${loai === 'kh-ngay' ? 'ngày' : 'tuần'} tuần ${tuan}${thu.length && loai === 'kh-ngay' ? ` (thứ ${thu.join(', ')})` : ''} - máy soạn.docx`;
  const f = await luuTaiLieu(ten, r.docx, 'soan');
  return {
    file: { id: f.id, ten: f.ten },
    file_mau: mau.ten,
    chuong_trinh: ctTuan.nguon,
    ...(mauSan ? { ghi_chu_mau: `Kho chưa có ${loai === 'kh-ngay' ? 'KH ngày' : 'KH tuần'} của cô nên em dùng mẫu dựng sẵn; tên giáo viên, người ký để [Cô điền]. Cô đính kèm một bản đã duyệt thì lần sau máy theo đúng file của cô${loai === 'kh-ngay' ? ' và chép lại giáo án cũ cùng đề tài' : ''}.` } : {}),
    ...(loai === 'kh-tuan' && !khoiTuan(a.khoi_tuan) ? { thieu: 'Chưa có nội dung 4 khối cả tuần (đón trẻ, thể dục sáng, ngoài trời, góc) nên file để khung [Cô điền]. Lần sau truyền khoi_tuan.' } : {}),
    nguon_cac_buoi: { chep_giao_an_cu: r.nguon['tham-khao'], ai_soan: r.nguon.ai, khung_de_co_dien: r.nguon.khung },
    can_co_quyet: [...ctTuan.canQuyet, ...r.canQuyet].slice(0, 30),
  };
}

/** chưa có danh sách trẻ đã lưu: tìm file danh sách lớp trong kho (kể cả file cô vừa đính kèm), chỉ đọc cột tên */
async function dsTreTuKho(): Promise<string[]> {
  const ds = (await tatCaTaiLieu()).filter(t => t.loai === 'xlsx' && t.kieu !== 'khgd')
    .sort((a, b) => Number(/danh.?s[aá]ch|h[oọ]c.?sinh/i.test(b.ten)) - Number(/danh.?s[aá]ch|h[oọ]c.?sinh/i.test(a.ten)) || b.ngay - a.ngay);
  const { readDanhSach } = await import('../danhgia/tre');
  for (const t of ds) {
    try { const tre = await readDanhSach(t.data); if (tre.length >= 5) { save(K_TRE, tre); return tre; } } catch { /* file khác, bỏ qua */ }
  }
  return [];
}

async function bangDanhGia(a: Args): Promise<Out> {
  const d = await khgd();
  const c = d.chuDe.find(x => x.so === num(a.chu_de));
  if (!c) return { loi: `Không có chủ đề ${a.chu_de}. Các chủ đề: ${d.chuDe.map(x => `${x.so}. ${x.ten}`).join('; ')}` };
  const daLuu = load<string[]>(K_TRE);
  const tre = daLuu?.length ? daLuu : await dsTreTuKho();
  if (!tre.length) return { loi: 'Chưa có danh sách trẻ. Cô đính kèm file danh sách lớp (Excel có cột "Họ tên") vào khung chat, hoặc dán danh sách ở trang "Đánh giá trẻ" một lần, máy sẽ nhớ.', trang: { id: 'danh-gia', ten: 'Đánh giá trẻ' } };
  const m = await import('../danhgia/cuoi-cd');
  const buf = await m.buildCuoiCd(d, c.so, tre);
  const f = await luuTaiLieu(m.tenFileCuoiCd(c), buf, 'danh-gia');
  return {
    file: { id: f.id, ten: f.ten }, chu_de: c.ten, so_tre: tre.length, so_nd: c.nd.length, ghi_chu: 'Ô kết quả để trống, cô đánh x (đạt) hoặc 0 (chưa đạt).',
    ...(tre.length !== SI_SO ? { can_co_quyet: [`Lớp có ${SI_SO} cháu nhưng danh sách đang có ${tre.length} cháu. Cô thêm/bớt cho đủ ở trang "Đánh giá trẻ" (mục Danh sách trẻ) rồi nhờ em tạo lại bảng.`] } : {}),
  };
}

async function bangBoSung(a: Args): Promise<Out> {
  const t = await layTaiLieu(str(a.id));
  if (!t) throw new Error('Không có tài liệu này trong kho.');
  if (t.loai !== 'xlsx') return { loi: 'Cần file Excel (.xlsx) bảng đánh giá cuối chủ đề đã đánh x / 0.' };
  const m = await import('../danhgia/bo-sung');
  let kq = await m.readKetQua(t.data);
  const ds = load<string[]>(K_TRE) ?? [];
  if (ds.length) kq = m.doiTenDu(kq, ds);
  const cd = m.chuaDat(kq);
  if (!cd.tre.length) return { chu_de: kq.tenCd, ket_qua: 'Không có cháu nào chưa đạt, không cần bảng bổ sung.', so_tre_chua_danh: cd.trong };
  const cfg = { lop: 'LỚP 5- 6 TUỔI SỐ 1 - TRƯỜNG CHÍNH', nguoiThucHien: '', phoHieuTruong: '', ...(load<Record<string, string>>(K_CFG) ?? {}) };
  const buf = await m.buildBoSung(kq, { lop: cfg.lop, nguoiThucHien: cfg.nguoiThucHien, phoHieuTruong: cfg.phoHieuTruong, thoiDiem: m.thoiDiemMacDinh(kq) });
  const f = await luuTaiLieu(m.tenFileBoSung(kq), buf, 'danh-gia');
  return { file: { id: f.id, ten: f.ten }, chu_de: kq.tenCd, so_tre_chua_dat: cd.tre.length, cac_nd_co_tre_chua_dat: cd.nd.map(n => `ND ${n.so}`), so_tre_chua_danh: cd.trong };
}

async function vanBan(a: Args): Promise<Out> {
  const noiDung = str(a.noi_dung);
  if (!noiDung.trim()) return { loi: 'Nội dung trống.' };
  const ten = `${str(a.ten).replace(/\.docx$/i, '').replace(/[\\/:*?"<>|]/g, '').trim() || 'Văn bản'}.docx`;
  const { taoVanBan } = await import('../kho/van-ban');
  const f = await luuTaiLieu(ten, await taoVanBan(noiDung), 'tro-ly');
  return { file: { id: f.id, ten: f.ten }, so_ky_tu: noiDung.length };
}

function quyDinh(): Out { return { ...QUY_DINH_TO }; }

function moTrang(a: Args): Out {
  const id = str(a.trang) as keyof typeof TRANG;
  if (!TRANG[id]) return { loi: `Không có trang "${a.trang}". Các trang: ${Object.keys(TRANG).join(', ')}` };
  // không bao giờ tin đường link AI viết: chỉ trả id trang đã biết, giao diện tự dựng link
  return { trang: { id, ten: TRANG[id] }, ly_do: str(a.ly_do) };
}

/**
 * Bộ đăng ký engine: mỗi công cụ AI gọi được = { nhãn hiển thị, hàm chạy }.
 * `satisfies` bắt buộc đủ engine cho mọi khai báo trong spec.ts (thiếu là lỗi biên dịch).
 */
export interface Engine { nhan: (a: Args) => string; chay: (a: Args, ctx: ToolCtx) => Promise<Out> | Out }

export const ENGINES = {
  tim_tai_lieu: { nhan: a => (a.tu_khoa ? `Tìm tài liệu “${a.tu_khoa}”` : 'Xem tài liệu trong kho'), chay: tim },
  doc_tai_lieu: { nhan: () => 'Đọc tài liệu', chay: doc },
  tra_ke_hoach_nam: { nhan: a => (a.tuan ? `Tra kế hoạch năm · tuần ${a.tuan}` : a.chu_de ? `Tra kế hoạch năm · chủ đề ${a.chu_de}` : 'Tra kế hoạch năm học'), chay: keHoachNam },
  tra_chuong_trinh: { nhan: a => (a.tuan ? `Tra chương trình tuần ${a.tuan}` : 'Tra chương trình'), chay: chuongTrinh },
  soat_giao_an: { nhan: () => 'Soát giáo án', chay: soat },
  sua_giao_an: { nhan: () => 'Sửa tự động giáo án', chay: sua },
  sua_noi_dung: { nhan: a => (Array.isArray(a.sua) && a.sua.length > 1 ? `Sửa ${a.sua.length} chỗ trong file` : 'Sửa chữ trong file'), chay: suaNoiDung },
  soan_ke_hoach: { nhan: a => `Soạn ${a.loai === 'kh-tuan' ? 'KH tuần' : 'KH ngày'} tuần ${a.tuan ?? '?'}`, chay: soan },
  tao_bang_danh_gia: { nhan: a => `Tạo bảng đánh giá chủ đề ${a.chu_de ?? '?'}`, chay: bangDanhGia },
  tao_bang_bo_sung: { nhan: () => 'Tạo bảng đánh giá bổ sung', chay: bangBoSung },
  tao_van_ban: { nhan: a => `Viết văn bản “${a.ten ?? ''}”`, chay: vanBan },
  soan_chuong_trinh_hoc: { nhan: a => `Soạn Chương trình học chủ đề ${a.chu_de ?? '?'}`, chay: async (a, ctx) => (await import('./engines/soan-chu-de')).soanChuongTrinhHoc(a, ctx) },
  soan_khgd_chu_de: { nhan: a => `Soạn KHGD chủ đề ${a.chu_de ?? '?'}`, chay: async (a, ctx) => (await import('./engines/soan-chu-de')).soanKhgdChuDe(a, ctx) },
  tra_quy_dinh_to: { nhan: () => 'Tra quy định của tổ', chay: quyDinh },
  mo_trang: { nhan: a => `Mở trang ${TRANG[a.trang as keyof typeof TRANG] ?? ''}`, chay: moTrang },
} satisfies Record<ToolName, Engine>;

const GIOI_HAN: Record<string, [number, number, string]> = { tuan: [1, 35, 'tuần'], chu_de: [1, 10, 'chủ đề'] };
/** kiểm tham số AI truyền theo khai báo trong spec.ts: thiếu, sai kiểu, ngoài khoảng thì nói rõ để gọi lại cho đúng */
function kiemThamSo(name: string, a: Args): string {
  const p = (AGENT_FUNCTIONS as readonly { name: string; parameters: { properties: object; required?: readonly string[] } }[]).find(f => f.name === name)!.parameters;
  for (const [k, kb] of Object.entries(p.properties as Record<string, { type: string; enum?: readonly string[] }>)) {
    const v = a[k];
    if (v === undefined || v === null || v === '') {
      if (p.required?.includes(k)) return k === 'tuan' ? 'Chưa biết tuần mấy: hỏi cô một câu.' : k === 'chu_de' ? 'Chưa biết chủ đề số mấy: tra kế hoạch năm hoặc hỏi cô một câu.' : `Thiếu ${k}.`;
      continue;
    }
    if (kb.type === 'INTEGER') {
      const n = num(v), g = GIOI_HAN[k];
      if (!Number.isInteger(n)) return `${k} phải là số nguyên.`;
      if (g && (n < g[0] || n > g[1])) return `Không có ${g[2]} ${n}: năm học có ${g[2]} ${g[0]}–${g[1]}.`;
    }
    if (kb.type === 'STRING' && typeof v !== 'string') return `${k} phải là chữ.`;
    if (kb.type === 'ARRAY' && !Array.isArray(v)) return `${k} phải là danh sách.`;
    if (kb.enum && !kb.enum.includes(String(v))) return `${k} chỉ nhận: ${kb.enum.join(', ')}.`;
  }
  return '';
}

export async function chayCongCu(name: string, args: Args, ctx: ToolCtx): Promise<Out> {
  const e = (ENGINES as Record<string, Engine>)[name];
  if (!e) return { loi: `Không có công cụ ${name}.` };
  const a = args && typeof args === 'object' ? args : {};
  const sai = kiemThamSo(name, a);
  if (sai) return { loi: sai };
  try { return await e.chay(a, ctx); } catch (err) {
    if (ctx.signal?.aborted) return { loi: 'Cô đã bấm dừng.' };
    const m = (err as Error).message ?? '';
    // câu báo của mình thì có dấu tiếng Việt; lỗi máy tiếng Anh không đưa cho cô đọc
    return /[à-ỹđ]/i.test(m) ? { loi: m } : { loi: 'Bước này chưa làm được vì máy gặp trục trặc.', chi_tiet: m.slice(0, 200) };
  }
}

/** nhãn ngắn hiện trên bước công cụ */
export function nhanCongCu(name: string, args: Args = {}): string {
  const e = (ENGINES as Record<string, Engine>)[name];
  return e ? e.nhan(args) : name;
}
