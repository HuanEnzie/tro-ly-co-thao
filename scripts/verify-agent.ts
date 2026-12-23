/**
 * Kiểm vòng chạy của trợ lý và máy chủ /api với mạng giả (không gọi AI thật):
 * rớt mạng, máy bận, trả rỗng, gọi lặp, tham số sai, hội thoại dài, che tên trẻ, khoá dò mã, lỗi không lộ ra ngoài.
 * Chạy: npx tsx scripts/verify-agent.ts
 */
import type { ChatContent, ChatPart } from '../src/kho/db';
import type { Program } from '../src/engine/types';
import { boMa } from '../src/ui/Md';

let failed = 0;
const ok = (c: unknown, m: string) => { if (!c) { failed++; console.log(`✘ ${m}`); } else console.log(`✔ ${m}`); };
const bo = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => bo.get(k) ?? null, setItem: (k: string, v: string) => void bo.set(k, v), removeItem: (k: string) => void bo.delete(k) } });
bo.set('tlct.dsTre', JSON.stringify(['Trẻ Thử Một', 'Trẻ Thử Hai', 'Trẻ Thử Hai Ba']));

const { CHO_LAI, goiChat, goiSoanBai, gonHoiThoai, LoiTam } = await import('../src/agent/api');
const { chayTroLy } = await import('../src/agent/run');
const { chayCongCu } = await import('../src/agent/tools');
const { cheTen, laDanhSachTre } = await import('../src/agent/rieng-tu');
CHO_LAI.ms = [5, 5];

const that = globalThis.fetch;
type Kich = (body: Record<string, unknown>, lan: number) => Response | Promise<Response>;
let lan = 0, gui: Record<string, unknown>[] = [];
const dat = (k: Kich) => { lan = 0; gui = []; globalThis.fetch = (async (_u: unknown, o: { body: string }) => { const b = JSON.parse(o.body); gui.push(b); return k(b, ++lan); }) as typeof fetch; };
const nd = (...x: unknown[]) => new Response(x.map(y => `${JSON.stringify(y)}\n`).join(''), { headers: { 'Content-Type': 'application/x-ndjson' } });
const xong = (parts: ChatPart[], finish = 'STOP') => nd({ xong: { parts, finish, used: 1, limit: 300 } });
const goi = (name: string, args: Record<string, unknown> = {}): ChatPart => ({ functionCall: { name, args } });
const co = (t: string): ChatContent => ({ role: 'user', parts: [{ text: t }] });
const ctx = { program: { chuDe: '', weeks: [] } as Program, passcode: 'x' };
const chay = (signal?: AbortSignal, status: string[] = []) => chayTroLy([co('chào')], ctx, { onUpdate: () => {}, onStatus: s => status.push(s), signal });
const chuCuoi = (c: ChatContent[]) => c[c.length - 1].parts.map(p => p.text ?? '').join('');
const loiCua = async (p: Promise<unknown>) => { try { await p; return ''; } catch (e) { return (e as Error).message; } };

// 1. rớt mạng, máy bận
dat((_, n) => { if (n < 3) throw new TypeError('Failed to fetch'); return xong([{ text: 'Dạ xong.' }]); });
const st: string[] = [];
ok(chuCuoi(await chay(undefined, st)) === 'Dạ xong.' && lan === 3 && st.includes('Trợ lý đang bận, em thử lại…'), 'rớt mạng 2 lần: tự gọi lại, cô thấy đang thử lại');
dat(() => nd({ d: 'Dạ, em' }, { loi: 'Máy AI đang bận.', thu_lai: true }));
ok(/đang bận/.test(await loiCua(chay())) && lan === 3, 'máy bận mãi: thử 3 lần rồi mới báo');
dat((_, n) => (n === 1 ? new Response('{"d":"Dạ"}\n{"xong":{"par', { headers: { 'Content-Type': 'application/x-ndjson' } }) : xong([{ text: 'Đủ.' }])));
ok(chuCuoi(await chay()) === 'Đủ.', 'câu trả lời bị cắt cụt: gọi lại lấy bản đủ');
dat(() => new Response('<html>504</html>', { status: 504 }));
ok(/đang bận/.test(await loiCua(chay())) && lan === 3, 'cổng máy chủ quá giờ (trang lỗi HTML): câu báo dễ hiểu');
dat(() => new Response(JSON.stringify({ error: 'Hôm nay trợ lý đã dùng hết 300 lượt.' }), { status: 429 }));
ok(/hết 300 lượt/.test(await loiCua(chay())) && lan === 1, 'hết lượt trong ngày: báo ngay, không gọi lại');

// 2. lỗi giữa chừng không mất việc đã làm
dat((_, n) => { if (n === 1) return xong([goi('tra_quy_dinh_to')]); throw new TypeError('x'); });
let luu: ChatContent[] = [];
await loiCua(chayTroLy([co('a')], ctx, { onUpdate: c => { luu = c; }, onStatus: () => {} }));
ok(luu.length === 3 && !!luu[2].parts[0].functionResponse, 'rớt mạng sau bước công cụ: kết quả bước đó đã được giữ');
dat(() => xong([{ text: 'Tiếp.' }]));
ok(chuCuoi(await chayTroLy(luu, ctx, { onUpdate: () => {}, onStatus: () => {} })) === 'Tiếp.' && (gui[0].contents as unknown[]).length === 3, 'bấm Thử lại: làm tiếp từ bước đã có');

// 3. trả rỗng, gọi lặp, dừng
dat((_, n) => (n === 1 ? xong([], 'MALFORMED_FUNCTION_CALL') : xong([{ text: 'Có đây.' }])));
ok(chuCuoi(await chay()) === 'Có đây.', 'trả rỗng: hỏi lại một lần');
dat(() => xong([]));
ok(/chưa trả lời được/.test(chuCuoi(await chay())) && lan === 2, 'rỗng hai lần: báo cô, không lặp mãi');
let t = 40;
dat((_, n) => (n < 9 ? xong([goi('tra_ke_hoach_nam', { tuan: t++ })]) : xong([{ text: 'Em vướng.' }])));
ok((await chay()).flatMap(c => c.parts).filter(p => /Dừng lại, nói ngắn/.test(String(p.functionResponse?.response.loi))).length === 4, 'một công cụ hỏng liền 4 lần (tham số đổi chút ít): không chạy nữa, bảo trợ lý báo cô');
dat(() => xong([goi('tra_ke_hoach_nam', { tuan: 99 })]));
const lap = await chay();
const kqs = lap.flatMap(c => c.parts).filter(p => p.functionResponse).map(p => String(p.functionResponse!.response.loi));
ok(/Không có tuần 99/.test(kqs[0]) && /Đừng gọi lại y hệt/.test(kqs[2]) && lan === 12 && lap[lap.length - 1].role === 'model', 'gọi lặp y hệt: chặn từ lần 3, tối đa 12 vòng, hội thoại vẫn kết thúc bằng lời của trợ lý');
const c1 = new AbortController();
dat((_, n) => { if (n === 1) setTimeout(() => c1.abort(), 2); throw new TypeError('x'); });
CHO_LAI.ms = [5_000, 5_000];
const t0 = Date.now();
ok(/Em đã dừng/.test(chuCuoi(await chay(c1.signal))) && Date.now() - t0 < 1_000, 'bấm Dừng lúc đang chờ gọi lại: dừng ngay');
CHO_LAI.ms = [5, 5];

// 4. tham số sai
const loi = async (n: string, a: Record<string, unknown>) => String((await chayCongCu(n, a, ctx)).loi);
ok(/năm học có tuần 1–35/.test(await loi('soan_ke_hoach', { loai: 'kh-ngay', tuan: 40 })), 'soạn tuần 40: nói rõ chỉ có tuần 1–35');
ok(/tuần mấy/.test(await loi('soan_ke_hoach', { loai: 'kh-ngay' })) && /chỉ nhận: kh-ngay, kh-tuan/.test(await loi('soan_ke_hoach', { loai: 'thang', tuan: 3 })), 'thiếu tuần, loại lạ');
ok(/phải là danh sách/.test(await loi('sua_noi_dung', { id: 'a', sua: 'x' })) && /Không có công cụ/.test(await loi('xoa_het', {})), 'kiểu sai, công cụ lạ');

// 4b. sửa chữ theo lời cô: đọc lại file phải thấy đúng câu mới (chèn chữ giữa câu từng bị dồn xuống cuối câu)
{
  const { readFileSync } = await import('node:fs');
  const { cauHong, suaChac } = await import('../src/agent/sua-chac');
  const b = readFileSync('tests/fixtures/kh-ngay-t14.docx'), goc = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  const tc = 'Trò chơi "Ai đo nhanh, nói đúng":', cc = 'Chia lớp thành các đội, chọn nhanh đồ vật theo yêu cầu của cô (ví dụ: tìm vật đo được 4 lần thước), đo và báo cáo kết quả.';
  const moi = ['Trò chơi “Thợ may tài ba”:', '- Cách chơi: Chia lớp thành các nhóm, khi nhạc dừng đại diện nhóm đọc to kết quả đo được của từng băng vải.', '- Luật chơi: Nhóm nào đo nhanh nhất và đọc kết quả đúng nhất sẽ thắng.'];
  for (const [ten, tim, thay] of [['dòng cách bằng xuống dòng', `${tc}\n-${cc}`, moi.join('\n')], ['dòng cách bằng “ / ”', `${tc} / -${cc}`, moi.join(' / ')], ['tìm một dòng, thay nhiều dòng “ / ”', tc, moi.join(' / ')]]) {
    const r = await suaChac(goc, [{ tim, thay, o: 'Trò chơi "Ai đo nhanh, nói đúng":', tatCa: true }]);
    const hong = await cauHong(r.data, moi);
    ok(r.kq[0].soCho === 1 && !hong.length, `đổi trò chơi, ${ten}: đủ 3 dòng đúng nguyên văn, ghi sai tên chỗ vẫn sửa được${hong.length ? ` — hỏng: ${hong[0]}` : ''}`);
  }
  const r = await suaChac(goc, [{ tim: cc, thay: cc.replace('chọn nhanh đồ vật', 'cùng nhau chọn thật nhanh đồ vật') }]);
  ok(r.kq[0].soCho === 1 && !(await cauHong(r.data, [cc.replace('chọn nhanh đồ vật', 'cùng nhau chọn thật nhanh đồ vật')])).length, 'chèn chữ giữa câu: đúng chỗ');
}

// 5. hội thoại dài
const dai: ChatContent[] = [];
for (let i = 0; i < 40; i++) dai.push(co(`câu ${i}`), { role: 'model', parts: [goi('doc_tai_lieu', { id: `${i}` })] }, { role: 'user', parts: [{ functionResponse: { name: 'doc_tai_lieu', response: { ten: `f${i}`, noi_dung: 'chữ '.repeat(3500) } } }] }, { role: 'model', parts: [{ text: 'dạ' }] });
const gon = gonHoiThoai(dai);
const doi = gon.every((c, i) => !c.parts.some(p => p.functionResponse) || gon[i - 1]?.parts.some(p => p.functionCall));
ok(JSON.stringify(gon).length <= 260_000 && gon.length <= 150 && gon[0].parts[0].text && doi && JSON.stringify(gon.slice(-6)) === JSON.stringify(dai.slice(-6)), `hội thoại ${dai.length} lượt: gửi ${gon.length} lượt, các lượt cuối giữ nguyên, lệnh và kết quả đi đủ đôi`);
ok(gonHoiThoai(dai.slice(0, 8)).length === 8 && dai[2].parts[0].functionResponse!.response.noi_dung, 'hội thoại ngắn giữ nguyên, bản lưu không bị đổi');

// 6. riêng tư: tên cháu, số điện thoại không rời máy; cô vẫn thấy tên thật
dat(() => nd({ d: 'Cháu [trẻ 3] ngoan.' }, { xong: { parts: [{ text: 'Cháu [trẻ 3] ngoan.' }, goi('tao_van_ban', { ten: 'Thư', noi_dung: 'Gửi mẹ cháu [trẻ 1]' })], used: 1, limit: 2 } }));
let chayChu = '';
const kq = await goiChat([co('Viết cho trẻ thử hai ba, mẹ 0912 345 678'), { role: 'model', parts: [goi('tim_tai_lieu', { tu_khoa: 'Trẻ Thử Một' })] }, { role: 'user', parts: [{ functionResponse: { name: 'tim_tai_lieu', response: { ket_qua: [{ ten: 'Trẻ Thử Hai 0987654321.docx' }] } } }] }], 'x', { onText: s => { chayChu = s; }, nguCanh: 'file “Trẻ Thử Một”' });
const daGui = JSON.stringify(gui[0]);
ok(!/thử (một|hai)|0912|0987/i.test(daGui) && /\[trẻ 3\]/.test(daGui), 'tên cháu và số điện thoại được che ở cả câu nhắn, tham số, kết quả công cụ, ngữ cảnh');
ok(chayChu === 'Cháu Trẻ Thử Hai Ba ngoan.' && /Trẻ Thử Một/.test(String(kq.parts[1].functionCall!.args!.noi_dung)), 'nhận về đổi lại tên thật');
ok(cheTen([]).che('Trẻ Thử Một') === 'Trẻ Thử Một' && cheTen(['An']).che('An toàn') === 'An toàn', 'chưa có danh sách / tên một chữ: không che nhầm');
const ho = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ'];
ok(laDanhSachTre({ loai: 'xlsx', kieu: 'khac', text: ho.map((h, i) => `| ${i + 1} | ${h} Văn Thử | x |`).join('\n') }), 'danh sách không có tiêu đề “Họ tên”: vẫn nhận ra');
dat(() => new Response(JSON.stringify({ text: '{}' })));
await goiSoanBai('Bài, gọi 0912345678', 'x');
ok(!/0912/.test(JSON.stringify(gui[0])), 'lời nhờ soạn bài cũng che số');

// 7. máy chủ
process.env.APP_PASSCODE = 'ma-thu'; process.env.GEMINI_API_KEY = 'khoa-thu'; process.env.GEMINI_MODELS = 'm1,m2';
delete process.env.ALLOWED_ORIGINS;
const api = await import('../api/chat'), rv = await import('../api/review');
const { validContents } = await import('../api/_lib/may-chu');
const yc = (b: unknown, ip = '1.1.1.1') => new Request('http://x/api/chat', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'x-real-ip': ip } });
const doc = async (r: Response) => ({ st: r.status, b: (await r.json()) as Record<string, unknown> });
const im = console.error; console.error = () => {};
const gem = (status: number, body: unknown) => { lan = 0; globalThis.fetch = (async () => { lan++; return new Response(JSON.stringify(body), { status }); }) as typeof fetch; };
const cauHoi = { passcode: 'ma-thu', contents: [co('a')] };
gem(200, { candidates: [{ content: { parts: [{ text: 'dạ' }] }, finishReason: 'STOP' }] });
ok((await doc(await api.POST(yc(cauHoi)))).st === 200, 'máy chủ: đúng mã thì chạy');
ok((await doc(await api.POST(yc('khong phai json')))).st === 400 && (await doc(await api.POST(yc('x'.repeat(900_001))))).st === 413 && (await doc(await rv.POST(yc('x'.repeat(300_001))))).st === 413, 'yêu cầu hỏng, quá dài bị trả lại');
gem(503, { error: { message: 'The model is overloaded. key=khoa-thu' } });
let r = await doc(await api.POST(yc(cauHoi)));
ok(r.st === 503 && r.b.thu_lai === true && /đang bận/.test(String(r.b.error)) && lan === 2, 'AI quá tải: thử hết các mô hình, báo tiếng Việt, cho gọi lại');
gem(400, { error: { message: 'Please ensure that function call turn comes immediately after… khoa-thu' } });
r = await doc(await api.POST(yc(cauHoi)));
ok(!/khoa-thu|function call/i.test(JSON.stringify(r.b)) && /[ạảấ]/.test(String(r.b.error)), 'lỗi lạ của AI: không đưa nguyên văn tiếng Anh, không lộ khoá');
gem(429, { error: { message: 'You exceeded your current quota' } });
r = await doc(await api.POST(yc({ ...cauHoi, task: 'soan-bai', user: 'x' })));
ok(r.st === 429 && !r.b.thu_lai && /một phút/.test(String(r.b.error)), 'AI hết hạn mức: bảo cô đợi, không gọi dồn');
ok(!validContents([{ role: 'user', parts: [{ fileData: { fileUri: 'x' } }] }]) && !validContents([{ role: 'model', parts: [{ text: 'a' }] }]) && !validContents([{ role: 'user', parts: [{ text: 5 }] }]) && validContents(cauHoi.contents), 'chỉ nhận chữ và công cụ, hội thoại bắt đầu bằng cô');
for (let i = 0; i < 10; i++) await api.POST(yc({ ...cauHoi, passcode: `sai${i}` }, '9.9.9.9'));
ok((await api.POST(yc(cauHoi, '9.9.9.9'))).status === 429 && (await rv.POST(yc(cauHoi, '9.9.9.9'))).status === 429 && (await api.POST(yc({ ...cauHoi, passcode: 'sai' }, '8.8.8.8'))).status === 401, 'dò mã 10 lần: máy đó bị khoá 10 phút ở mọi hàm, máy khác không ảnh hưởng');
process.env.ALLOWED_ORIGINS = 'https://a.vn';
const o = (g: string) => api.OPTIONS(new Request('http://x', { headers: { origin: g } })).headers.get('access-control-allow-origin');
ok(o('https://a.vn') === 'https://a.vn' && o('https://b.vn') === null, 'tên miền lạ không được gọi');
console.error = im; globalThis.fetch = that;
ok(new LoiTam('x') instanceof Error, 'lỗi tạm thời là Error thường, màn hình cũ vẫn đọc được');

// ---- mã file nội bộ không hiện ra cho cô ----
for (const [vao, ra] of [['file `a.docx` (id: `my0h82lqkjbm0`) theo', 'file `a.docx` theo'], ['file (id: my0h82lqkjbm0).', 'file.'], ['đang chạy (id: my0', 'đang chạy'], ['xem [id: my0h82lqkjbm0] nhé', 'xem nhé'], ['Trẻ (ID bài) hát (2 lần)', 'Trẻ (ID bài) hát (2 lần)']]) ok(boMa(vao) === ra, `bỏ mã file: “${vao}” thành “${boMa(vao)}”`);

console.log(failed ? `\n${failed} kiểm tra chưa đạt.` : '\nTất cả kiểm tra đều đạt.');
process.exit(failed ? 1 : 0);
