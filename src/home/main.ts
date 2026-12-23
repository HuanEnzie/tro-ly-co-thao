/** Trang chủ: phim chạy theo cuộn, vòng năm học bấm được. Chữ và nút có sẵn trong HTML, phim nạp sau. */
import type { Phim } from './phim';
import { CHU_DE, gon, homNay, khoang, LV, ngay, THU_TEN, TUAN, viTri, vongNam } from './nam-hoc';

const $ = <T extends Element>(q: string) => document.querySelector(q) as T;
const root = document.body, khung = $<HTMLElement>('.phim'), dinh = $<HTMLElement>('.dinh'), man = $<HTMLCanvasElement>('#man');
const itDong = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sau = TUAN[Math.min(viTri() + 1, TUAN.length - 1)];
document.querySelectorAll('[data-tuan-sau]').forEach(x => { x.textContent = String(sau.t); });

// ---------------------------------------------------------------- lần sau vào thẳng app
const o = $<HTMLInputElement>('#vao-thang');
try { o.checked = localStorage.getItem('tlct.vaoThang') === '1'; } catch { o.closest('label')!.hidden = true; }
o.onchange = () => { try { if (o.checked) localStorage.setItem('tlct.vaoThang', '1'); else localStorage.removeItem('tlct.vaoThang'); } catch { /* trình duyệt không cho lưu */ } };

// ---------------------------------------------------------------- vòng năm học
function dungVong() {
  const v = vongNam(), nay = viTri(); let chon = nay;
  const mau = ['#ffd24a', '#ff8fa3', '#7fd08d', '#6fbdf0', '#ff9b45', '#a5e08a', '#ff7468', '#7ddfe0', '#ffc2cc', '#c9b8ff'];
  $('#vong').innerHTML = `<svg viewBox="-500 -500 1000 1000" role="group" aria-label="35 tuần của năm học">${v.tuan.map((w, i) => {
    const d = (w.goc * 180) / Math.PI;
    return `<g data-i="${i}" transform="rotate(${d.toFixed(2)})"><rect class="nen" x="-37" y="-490" width="74" height="262" rx="34"/>${w.ngay.map(k => `<circle cy="${-(252 + k * 50)}" r="${(15 + k * 2.7).toFixed(1)}" fill="${mau[(w.c - 1) % 10]}"/>`).join('')}</g>`;
  }).join('')}<text y="22" id="so-tuan"></text><text class="nho" y="72" id="so-ten"></text></svg>`;
  const veLai = (cham = false) => {
    const t = TUAN[chon], cd = CHU_DE.find(c => c.so === t.c)!, h = homNay();
    $('#vong').querySelectorAll('g').forEach((g, i) => g.classList.toggle('chon', i === chon));
    $('#so-tuan').textContent = String(t.t); $('#so-ten').textContent = chon === nay ? 'tuần này' : 'tuần';
    const e = $('#tuan'); e.textContent = '';
    const them = (cha: Element, ten: string, cls = '', chu = '') => { const x = document.createElement(ten); if (cls) x.className = cls; if (chu) x.textContent = chu; cha.append(x); return x; };
    const dau = them(e, 'div', 't-dau'); them(dau, 'b', '', `Tuần ${t.t}: ${t.n}`); const nut = them(dau, 'span');
    for (const [k, ten, d] of [[-1, 'Tuần trước', 'M15 5l-7 7 7 7'], [1, 'Tuần sau', 'M9 5l7 7-7 7']] as const) {
      const b = them(nut, 'button') as HTMLButtonElement; b.type = 'button'; b.setAttribute('aria-label', ten); b.dataset.k = String(k); b.disabled = !TUAN[chon + k];
      b.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
      b.onclick = () => { chon += k; veLai(); (document.querySelector<HTMLButtonElement>(`#tuan button[data-k="${k}"]:not(:disabled)`) ?? $<HTMLButtonElement>('#tuan button:not(:disabled)')).focus(); };
    }
    them(e, 'p', 't-phu', `${khoang(t)}, chủ đề ${cd.ten}`);
    const ul = them(e, 'ul', 't-ngay');
    t.h.forEach((x, j) => { const li = them(ul, 'li', x && chon === nay && h.laHomNay && h.thu === THU_TEN[j] ? 'nay' : ''); const i = them(li, 'i') as HTMLElement; i.style.background = x ? LV[x[0]]?.[1] ?? '#8f88ab' : '#ffffff24'; them(li, 'span', '', `${THU_TEN[j].replace('Thứ ', 'T. ')} ${gon(ngay(t.a, j))}`); them(li, 'div', '', x ? [x[1], x[2]].filter(Boolean).join(': ') : 'Nghỉ'); });
    if (cham && innerWidth < 768) $('#tuan').scrollIntoView({ block: 'nearest', behavior: itDong ? 'auto' : 'smooth' });
  };
  $('#vong').addEventListener('click', ev => { const g = (ev.target as Element).closest('g[data-i]'); if (g) { chon = Number((g as SVGElement).dataset.i); veLai(true); } });
  veLai();
}
dungVong();

// ---------------------------------------------------------------- phim
/** mốc cuộn → giây phim; đoạn đứng yên là chỗ dừng để đọc chữ */
const MOC: [number, number][] = [[0, 1.75], [0.03, 1.75], [0.15, 3.0], [0.3, 4.34], [0.46, 7], [0.6, 8.5], [0.7, 9.75], [0.8, 10.32], [0.93, 12.3], [1, 12.4]];
const giay = (p: number) => { for (let i = 1; i < MOC.length; i++) if (p <= MOC[i][0]) { const [a, x] = MOC[i - 1], [b, y] = MOC[i]; return x + ((y - x) * (p - a)) / (b - a); } return MOC[MOC.length - 1][1]; };
const loi = [...document.querySelectorAll<HTMLElement>('[data-tu]')].map(e => ({ e, tu: Number(e.dataset.tu), den: Number(e.dataset.den) }));

let phim: Phim | null = null, t = 0, dich = 1.75, moDau = 0, tiLe = 1, rap: { am: HTMLAudioElement } | null = null, trongKhung = true, xoay = 0, id = 0, truoc = 0;
const diem = () => { const r = khung.getBoundingClientRect(), h = r.height - innerHeight; return h > 0 ? Math.min(1, Math.max(0, -r.top / h)) : 0; };

function coLai() {
  if (!phim) return;
  const r = (rap ? $<HTMLElement>('#rap') : dinh).getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), k = Math.min(dpr, Math.sqrt(1.9e6 / (r.width * r.height))) * tiLe;
  phim.co(Math.max(2, Math.round(r.width * k)), Math.max(2, Math.round(r.height * k)), !!rap, parseFloat(getComputedStyle(loi[0].e).left) / r.width);
}
function hienChu(x: number) { if (!rap) loi.forEach(l => l.e.classList.toggle('hien', x >= l.tu && x <= l.den)); root.classList.toggle('toi', !!rap || (trongKhung && ((x > 4.78 && x < 9.08) || x > 11))); root.classList.toggle('bay', !rap && trongKhung && x > 9.05 && x < 10.9); }

// máy chậm: hạ dần độ nét của khung phim để giữ chuyển động mượt
let dem = 0, tong = 0;
function doToc(ms: number) { if (ms > 120) return; tong += ms; if (++dem < 45) return; const tb = tong / dem; dem = tong = 0; if (tb > 27 && tiLe > 0.45) { tiLe *= 0.78; coLai(); } }

function nhip(now: number) {
  id = requestAnimationFrame(nhip);
  if (!phim || document.hidden || (!trongKhung && !rap)) { truoc = now; return; }
  const dt = Math.min(0.05, (now - truoc) / 1000); let dung = false;
  if (rap) t = rap.am.currentTime;
  else {
    if (moDau < 1.75) { moDau += dt; } // cảnh mở đầu tự chạy một lần, cuộn xuống thì đi tiếp luôn
    const p = diem(); dich = p > 0.03 ? giay(p) : Math.min(1.75, moDau); if (p > 0.03) moDau = 1.75;
    const b = (dich - t) * (1 - Math.exp(-dt * 9)); t = p <= 0.03 && dich < 1.75 && Math.abs(dich - t) < 0.2 ? dich : t + Math.max(-7 * dt, Math.min(7 * dt, b));
    if (Math.abs(dich - t) < 0.002) t = dich;
    if (Math.abs(dich - t) < 0.001 && moDau >= 1.75) { if (now - truoc < 30) return; dung = true; } // đang đứng yên: 30 hình/giây là đủ
  }
  if (!dung) doToc(now - truoc); truoc = now; xoay += dt;
  phim.ve(Math.min(12.48, t), rap ? t : xoay); hienChu(t);
  if (rap) $<HTMLInputElement>('#rap-tua').value = String(t);
}

async function batPhim() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) return;
  g.getExtension('WEBGL_lose_context')?.loseContext();
  const { dungPhim } = await import('./phim');
  phim = await dungPhim(man, homNay(), homNay(new Date(), 1), vongNam());
  if (itDong) { root.classList.add('tinh'); coLai(); phim.ve(1.75, 0); addEventListener('resize', () => { coLai(); phim!.ve(1.75, 0); }); return; }
  root.classList.add('co-phim'); $<HTMLElement>('#xem-phim').hidden = false; coLai();
  if (diem() > 0.03) { moDau = 1.75; t = giay(diem()); }
  let rw = innerWidth, rh = innerHeight;
  addEventListener('resize', () => { if (innerWidth === rw && Math.abs(innerHeight - rh) < 1) return; rw = innerWidth; rh = innerHeight; coLai(); if (phim) { phim.ve(Math.min(12.48, t), xoay); } });
  new IntersectionObserver(([e]) => { trongKhung = e.isIntersecting; root.classList.toggle('qua', !trongKhung); if (!trongKhung) root.classList.remove('toi', 'bay'); }, { rootMargin: '-60px 0px 0px' }).observe(khung);
  truoc = performance.now(); cancelAnimationFrame(id); id = requestAnimationFrame(nhip);
}

// ---------------------------------------------------------------- rạp: xem trọn phim có nhạc
const hop = $<HTMLDialogElement>('#rap'), chay = $<HTMLButtonElement>('#rap-chay');
$<HTMLButtonElement>('#xem-phim').onclick = async () => {
  const { default: nhac } = await import('./nhac-phim.m4a?url'), am = new Audio(nhac);
  rap = { am }; hop.prepend(man); hop.showModal(); coLai();
  am.onplay = () => { chay.textContent = 'Dừng'; }; am.onpause = () => { chay.textContent = am.ended ? 'Xem lại' : 'Chạy tiếp'; };
  chay.onclick = () => { if (am.paused) void am.play(); else am.pause(); };
  await am.play().catch(() => { chay.textContent = 'Chạy'; });
};
$<HTMLInputElement>('#rap-tua').oninput = e => { if (rap) { rap.am.pause(); rap.am.currentTime = Number((e.target as HTMLInputElement).value); } };
$<HTMLButtonElement>('#rap-dong').onclick = () => hop.close();
hop.onclose = () => { rap?.am.pause(); rap = null; dinh.prepend(man); t = giay(diem()); coLai(); };

batPhim().catch(e => { console.warn('Không dựng được phim, giữ trang chữ:', e); root.classList.remove('co-phim', 'tinh'); });
