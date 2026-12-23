/**
 * Service worker của trang (chỉ có ở bản dựng): mở được khi mất mạng, mở nhanh khi mạng yếu.
 * vite.config.ts thay __BAN__ bằng mã bản, __DS__ bằng danh sách file của bản đó, rồi ghi ra /sw.js.
 *
 *  - Trang HTML: hỏi mạng trước (cô luôn được bản mới), quá 3 giây hoặc mất mạng thì dùng bản lưu.
 *  - File trong assets/ có mã băm trong tên: có bản lưu thì dùng ngay, chưa có thì tải rồi lưu.
 *  - Ảnh, biểu tượng, manifest: bản lưu trước (đổi nội dung là đổi mã bản). File Word mẫu: mạng trước.
 *  - /api/ và mọi địa chỉ máy chủ khác: không đụng tới, không bao giờ lưu.
 *
 * Bản HTML dùng khi mất mạng chỉ được lưu lúc CÀI bản mới, cùng lúc với đủ file của nó,
 * nên không có chuyện HTML mới gọi file chưa lưu. File của bản liền trước được giữ lại cho thẻ đang mở dở.
 */
const BAN = '__BAN__';
/** nen: phải có mới cài xong. them: lưu dần khi máy rảnh. rieng: ảnh nặng, dùng tới mới lưu. trang: file không có mã băm */
const DS = __DS__;
const GOC = new URL('./', self.location).pathname;
const TRANG = `tlct-trang-${BAN}`, TEP = 'tlct-tep';
const CHO_MANG = 3000;

const url = f => new URL(GOC + f, self.location).href;

self.addEventListener('install', e => e.waitUntil((async () => {
  const trang = await caches.open(TRANG), tep = await caches.open(TEP);
  await Promise.all([
    ...DS.trang.map(async f => {
      const r = await fetch(url(f), { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      // máy chủ còn trả HTML của bản khác (đang đăng dở): bỏ, lần sau cài lại
      const can = DS.vao[f];
      if (can && !(await r.clone().text()).includes(can)) throw new Error(`${f}: chưa phải bản ${BAN}`);
      await trang.put(url(f), r);
    }),
    ...DS.nen.map(f => luuTep(tep, f)),
  ]);
  await trang.put(url('__ds'), new Response(JSON.stringify({ luc: Date.now(), tep: [...DS.nen, ...DS.them, ...DS.rieng] })));
  await self.skipWaiting();
})()));

async function luuTep(tep, f) {
  if (await tep.match(url(f))) return;
  const r = await fetch(url(f));
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  await tep.put(url(f), r);
}

self.addEventListener('activate', e => e.waitUntil((async () => {
  // giữ bản này và bản liền trước, dọn phần còn lại
  const ban = [];
  for (const k of await caches.keys()) {
    if (!k.startsWith('tlct-trang-')) continue;
    const ds = await (await (await caches.open(k)).match(url('__ds')))?.json();
    ban.push({ k, luc: k === TRANG ? Infinity : ds?.luc ?? 0, tep: ds?.tep ?? [] });
  }
  ban.sort((a, b) => b.luc - a.luc);
  for (const b of ban.slice(2)) await caches.delete(b.k);
  const giu = new Set(ban.slice(0, 2).flatMap(b => b.tep).map(url));
  const tep = await caches.open(TEP);
  for (const q of await tep.keys()) if (!giu.has(q.url)) await tep.delete(q);
  await self.clients.claim();
})()));

/** trang báo máy đang rảnh: lưu nốt các phần chưa mở tới, từng file một để không giành mạng của cô */
let dangLuu = null;
self.addEventListener('message', e => {
  if (e.data !== 'luu-truoc') return;
  dangLuu ??= (async () => {
    const tep = await caches.open(TEP);
    for (const f of DS.them) await luuTep(tep, f);
  })().catch(() => undefined).finally(() => { dangLuu = null; });
  e.waitUntil(dangLuu);
});

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(GOC) || q.headers.has('range')) return;
  const f = decodeURIComponent(u.pathname.slice(GOC.length));
  if (f.startsWith('api/') || f === 'sw.js') return;
  if (q.mode === 'navigate') {
    const luu = f === '' || f === 'index.html' ? '' : /^app(\/(index\.html)?)?$/.test(f) ? 'app/' : null;
    if (luu !== null) e.respondWith(mangTruoc(e, luu));
  } else if (f.startsWith('assets/')) e.respondWith(banLuuTruoc(e, TEP));
  else if (f.startsWith('mau/')) e.respondWith(mangTruoc(e, f));
  else if (DS.trang.includes(f)) e.respondWith(banLuuTruoc(e, TRANG));
});

async function mangTruoc(e, f) {
  const mang = fetch(e.request, { cache: 'no-cache' });
  mang.catch(() => undefined);
  const luu = async () => (await caches.open(TRANG)).match(url(f));
  let hen;
  const cham = new Promise(ok => { hen = setTimeout(ok, CHO_MANG); });
  try {
    const r = await Promise.race([mang, cham]);
    // 404 / 5xx lúc máy chủ trục trặc: vẫn mở được bằng bản lưu
    if (r && (r.ok || r.type === 'opaqueredirect')) return r;
    return (await luu()) ?? (r || await mang);
  } catch (loi) {
    const c = await luu();
    if (c) return c;
    throw loi;
  } finally { clearTimeout(hen); }
}

async function banLuuTruoc(e, ten) {
  const kho = await caches.open(ten);
  const c = await kho.match(e.request.url);
  if (c) return c;
  const r = await fetch(e.request);
  // chỉ lưu file thật (có trang chủ trả trang HTML báo lỗi với mã 200)
  if (r.ok && r.type === 'basic' && !/text\/html/.test(r.headers.get('content-type') ?? '')) {
    const b = r.clone();
    e.waitUntil(kho.put(e.request.url, b).catch(() => undefined)); // hết chỗ: vẫn chạy bằng mạng
  }
  return r;
}
