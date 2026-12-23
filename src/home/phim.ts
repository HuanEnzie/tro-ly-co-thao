/**
 * Phim 12,5 giây của trang chủ. Dựng từ mẫu Atlas Stripe Motion (nhịp, đường chuyển cảnh, nhạc), đổi vật và nội dung cho app:
 * chong chóng giấy trên tờ kế hoạch hôm nay, cô bấm Soạn, dấu tích, vòng 173 ngày học của cả năm, xong rồi, tên app.
 *
 * Toạ độ: gốc ở giữa khung, đơn vị ảo. `bo` cho biết khung ngang hay dọc và chỗ đặt sân khấu,
 * nên cùng một phim chạy được trên laptop, điện thoại dọc và khi xuất video.
 */
import T from './vendor/three.js';
import type { ToHomNay, VongNam } from './nam-hoc';

type C = CanvasRenderingContext2D;
const { sin, cos, PI: P, abs, min, max, floor, exp } = Math, TAU = P * 2;
const cl = (x: number) => min(1, max(x, 0));
const u = (x: number, a: number, b: number) => cl((x - a) / (b - a));
const s = (x: number, a: number, b: number) => { const v = u(x, a, b); return v * v * (3 - 2 * v); };
const o = (x: number, a: number, b: number) => 1 - (1 - u(x, a, b)) ** 4;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const spring = (x: number, a: number, b: number) => { const t = u(x, a, b); return 1 - (1 - t) ** 4 * cos(6.7 * t); };
const pulse = (t: number, a: number, k = 10) => (t < a ? 0 : exp(-k * (t - a)));
const ease = (t: number, a: number, b: number) => { const x = u(t, a, b); return x ** 2.65 / (x ** 2.65 + (1 - x) ** 2.65); };

export const MAU = { muc: '#3b2a78', dam: '#1d1147', nhat: '#7a66c9', giay: '#fdfcff', chu: '#241a4d', do: '#e4574c', cam: '#ff9b45', troi: '#6fbdf0', hong: '#ff8fa3', vang: '#ffd24a', la: '#7fd08d' };
/** màu 10 chủ đề trên vòng năm học, hai chủ đề kề nhau luôn khác hẳn nhau */
export const MAU_CD = ['#ffd24a', '#ff8fa3', '#7fd08d', '#6fbdf0', '#ff9b45', '#a5e08a', '#ff7468', '#7ddfe0', '#ffc2cc', '#c9b8ff'];
const DAU = 'Andika', THAN = '"Be Vietnam Pro"';
export const DAI = 12.5;

export interface Bo { doc: boolean; phim: boolean }
interface Khung { X: number; Y: number; U: number; W: number; H: number; doc: boolean; S: [number, number]; sk: number; to: [number, number, number]; tit: { x: number; y: number; co: number; giua: boolean } }

/** chỗ đặt mọi thứ theo cỡ khung. phim = chạy cả màn hình, sân khấu ở giữa; không thì chừa cột chữ */
function tinhKhung(W: number, H: number, phim: boolean, le = 0): Khung {
  const doc = W / H < 0.95;
  const U = doc ? min(W / 1080, H / 1840) : min(W / 1920, H / 1080);
  const X = W / U / 2, Y = H / U / 2;
  if (doc) return { X, Y, U, W, H, doc, S: [0, phim ? 0 : -0.2 * Y], sk: 0.97, to: [0, phim ? 190 : -Y + 1000 + (Y - 960) * 0.45, 0.8 + (Y - 920) * 0.0005], tit: { x: 0, y: phim ? -Y + 420 : -Y + 322 + (Y - 960) * 0.2, co: 160, giua: true } };
  return { X, Y, U, W, H, doc, S: [phim ? 0 : 372, 0], sk: phim ? 1.12 : 0.94, to: [512, phim ? 0 : 4, 0.9], tit: { x: phim ? -810 : max(-X + le * 2 * X, -1290) + 6, y: phim ? -50 : -150, co: 178, giua: false } };
}

function chu(k: C, t: string, x: number, y: number, co: number, wt = 600, col = MAU.chu, align: CanvasTextAlign = 'left', font = THAN, ls = -0.03) {
  k.save(); k.fillStyle = col; k.textAlign = align; k.font = `${wt} ${co}px ${font}`; k.letterSpacing = `${ls * co}px`; k.fillText(t, x, y);
  const w = k.measureText(t).width; k.restore(); return w;
}
/** cỡ chữ lớn nhất ≤ co mà câu vẫn nằm gọn trong w */
function vua(k: C, t: string, w: number, co: number, wt = 600, font = THAN) { k.save(); k.font = `${wt} 100px ${font}`; const r = k.measureText(t).width; k.restore(); return min(co, (w / r) * 100); }
function xuongDong(k: C, t: string, w: number, co: number, wt: number, font: string, toiDa: number) {
  k.save(); k.font = `${wt} ${co}px ${font}`;
  const ra: string[] = []; let d = '';
  for (const x of t.split(' ')) { const m = d ? `${d} ${x}` : x; if (d && k.measureText(m).width > w) { ra.push(d); d = x; } else d = m; }
  ra.push(d);
  if (ra.length > toiDa) { ra.length = toiDa; let c = ra[toiDa - 1]; while (k.measureText(`${c}…`).width > w) c = c.slice(0, -1); ra[toiDa - 1] = `${c.trimEnd()}…`; }
  k.restore(); return ra;
}
const tron = (k: C, x: number, y: number, r: number, col: string) => { k.fillStyle = col; k.beginPath(); k.arc(x, y, r, 0, TAU); k.fill(); };
const hop = (k: C, x: number, y: number, w: number, h: number, r: number, col: string | CanvasGradient) => { k.fillStyle = col; k.beginPath(); k.roundRect(x, y, w, h, r); k.fill(); };
const net = (k: C, x: number, y: number, x2: number, y2: number, w: number, col: string) => { k.beginPath(); k.moveTo(x, y); k.lineTo(x2, y2); k.lineWidth = w; k.lineCap = 'round'; k.strokeStyle = col; k.stroke(); };
function dai(k: C, x: number, y: number, X: number, Y: number, ...cols: string[]) { const g = k.createLinearGradient(x, y, X, Y); cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); return g; }
const vai = (w: number, h: number) => { const a = document.createElement('canvas'); a.width = w; a.height = h; return a; };
function tich(k: C, x: number, y: number, r: number, a: number, col: string) {
  if (a <= 0) return;
  k.save(); k.translate(x, y); k.scale(r, r); k.beginPath(); k.lineWidth = 0.2; k.lineCap = k.lineJoin = 'round'; k.strokeStyle = col;
  const h = cl(a * 2.7), b = cl((a - 0.37) / 0.63);
  k.moveTo(-0.43, 0.018); k.lineTo(-0.43 + 0.294 * h, 0.018 + 0.304 * h); if (b > 0) k.lineTo(-0.136 + b * 0.61, 0.322 - 0.65 * b);
  k.stroke(); k.restore();
}

const mauV = (h: string) => new T.Vector3(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
const VR = `varying vec2 tx;varying vec3 n,eye,p;void main(){tx=uv;vec4 a=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*a;n=normalMatrix*normal;eye=-a.xyz;p=position;}`;

/** một cánh chong chóng: tam giác giấy, góc ngoài uốn ngược vào tâm */
function canh(g: any) {
  const N = 30, M = 18, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const w = i / N, d = (j / M) * (1 - w * 0.985);
    const b = 0.47 * sin(P * w) ** 0.86 * (1 - 0.14 * d), z = 0.36 * (1 - cos(P * w)) / 2 + 0.07 * sin(P * w) * d;
    pos.push(d * 176, b * 176, z * 176); uv.push(w, d);
    if (i < N && j < M) { const m = i * (M + 1) + j; idx.push(m, m + M + 1, m + 1, m + 1, m + M + 1, m + M + 2); }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** đầu ghim giữa chong chóng: nửa quả cầu dẹt */
function vom(g: any, r: number) {
  const N = 24, M = 8, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const a = (i / N) * TAU, b = (j / M) * (P / 2); pos.push(r * sin(b) * cos(a), r * sin(b) * sin(a), r * 0.7 * cos(b)); uv.push(0, 0.5);
    if (i < N && j < M) { const m = i * (M + 1) + j; idx.push(m, m + 1, m + M + 1, m + 1, m + M + 2, m + M + 1); }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export interface Phim { ve(t: number, nay?: number, mau?: number): void; /** le = lề trái của phần chữ trên trang, tính theo phần bề ngang */
  co(w: number, h: number, phim: boolean, le?: number): void; dep(): void; canvas: HTMLCanvasElement; khung(): Khung }

export async function dungPhim(canvas: HTMLCanvasElement, to: ToHomNay, sau: ToHomNay, vong: VongNam): Promise<Phim> {
  const thu = 'Soạn bài xong sớm Trợ lý cô Thảo Thứ Hai Bảy ệ ữ ợ ỹ 0123456789';
  await Promise.all([`700 90px ${DAU}`, `400 40px ${DAU}`, `500 40px ${THAN}`, `600 40px ${THAN}`, `700 40px ${THAN}`].map(f => document.fonts.load(f, thu)));

  const ra = canvas.getContext('2d', { alpha: false })!;
  const tam = vai(2, 2), tamC = tam.getContext('2d', { alpha: false })!; // khung phụ để cộng nhiều mẫu khi xuất video
  let c: C = ra, L = tinhKhung(canvas.width, canvas.height, false);
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  const Z = 540 / Math.tan(P / 15), cam = new T.PerspectiveCamera(24, 1, 1, 9000); cam.position.z = Z;

  // ---------------------------------------------------------------- ba tờ giấy
  const TIM = dai, kho = vai(8, 8).getContext('2d')!;
  function toGiay(i: number, to: ToHomNay) {
    const k = vai(1024, 1536).getContext('2d')!; k.scale(2, 2);
    const nen = [[`#6a53c4`, MAU.muc, '#2b1b66'], ['#ffc07a', MAU.cam, '#f4703c'], ['#ffe588', MAU.vang, '#f7b52c']][i], fg = i ? MAU.dam : '#fff';
    hop(k, 0, 0, 512, 768, 22, '#fff'); k.save(); k.clip();
    k.fillStyle = TIM(k, 0, 60, 420, 580, ...nen); k.fillRect(0, 0, 512, 572);
    k.strokeStyle = i ? '#1d114716' : '#ffffff1c'; k.lineWidth = 1; // ô ly
    for (let x = 32; x < 512; x += 32) { k.beginPath(); k.moveTo(x, 0); k.lineTo(x, 572); k.stroke(); }
    for (let y = 28; y < 572; y += 32) { k.beginPath(); k.moveTo(0, y); k.lineTo(512, y); k.stroke(); }
    const tit = [to.thu, 'Slide', 'Cả tuần'][i], phai = [to.ngay, to.ngay, to.khoang][i];
    chu(k, tit, 28, 92, vua(k, tit, i === 2 ? 270 : 300, 74, 700, DAU), 700, fg, 'left', DAU, -0.02);
    chu(k, phai, 484, 90, i === 2 ? 25 : 34, 600, fg, 'right');
    chu(k, `Tuần ${to.tuan}`, 30, 134, 26, 500, fg);
    const g = k.createRadialGradient(262, 356, 0, 262, 356, 215); g.addColorStop(0, i ? '#7a2b0055' : '#0c052e88'); g.addColorStop(1, '#0c052e00'); k.fillStyle = g; k.fillRect(0, 100, 512, 472);
    chu(k, ['Kế hoạch ngày', 'Bài giảng', 'Kế hoạch tuần'][i], 28, 546, 32, 600, fg);
    if (i === 2) to.lv.forEach((m, j) => { hop(k, 28 + j * 93, 612, 82, 82, 10, m ?? '#eceaf6'); chu(k, ['T2', 'T3', 'T4', 'T5', 'T6'][j], 69 + j * 93, 738, 24, 600, MAU.chu, 'center'); });
    else {
      chu(k, to.loai, 28, 616, 23, 600, '#6d6390');
      const co = to.ten.length > 46 ? 30 : 36; // cỡ chữ theo độ dài đề tài, tối đa hai dòng
      xuongDong(k, to.ten, 456, co, 700, DAU, 2).forEach((d, j) => chu(k, d, 28, 664 + j * (co + 12), co, 700, MAU.chu, 'left', DAU, -0.01));
    }
    k.restore();
    const a = new T.CanvasTexture(k.canvas); a.anisotropy = 8; return a;
  }
  const giayMau = (m: string, m2: string) => new T.ShaderMaterial({
    vertexShader: VR, side: T.DoubleSide, uniforms: { a: { value: mauV(m) }, b: { value: mauV(m2) }, t: { value: 0 } },
    fragmentShader: `varying vec3 n,eye,p;varying vec2 tx;uniform vec3 a,b;uniform float t;
      float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
      void main(){vec3 N=normalize(n),V=normalize(eye);float mat=gl_FrontFacing?0.:1.;if(!gl_FrontFacing)N=-N;
      vec3 l=normalize(vec3(-.45,.75,.8));float d=max(0.,dot(N,l));
      vec3 col=mix(b,a,mat);
      vec3 H=normalize(l+V);float sp=pow(max(0.,dot(N,H)),26.);
      vec3 R=reflect(-V,N);float q=R.x*.8+R.y*.7;
      vec3 nhu=.5+.5*cos(vec3(0.,2.1,4.2)+q*4.2+t*.8+tx.y*2.);
      col=col*(.6+.52*d)+col*nhu*.16+vec3(1.)*(sp*.42+.16*smoothstep(.16,.0,abs(q-.35+.1*sin(t))));
      col*=.8+.2*smoothstep(0.,.35,tx.y+(1.-tx.x)*.25);col+=(h(floor(tx*vec2(260.,190.)))-.5)*.035;
      gl_FragColor=vec4(col,1.);}` });
  const hinhCanh = canh(new T.BufferGeometry()), hinhGhim = vom(new T.BufferGeometry(), 17);
  const mauCanh = ([['#ef4b3f', '#ff9c8f'], ['#ffc61a', '#ffe07a'], ['#3aa3ee', '#9ed6fb'], ['#4fbf63', '#a9e6b1']] as const).map(([a, b]) => giayMau(a, b));
  const mauGhim = giayMau('#fff7e0', '#ffffff');
  const canh3d = new T.Scene();
  const vatBo = `varying vec3 p;void main(){vec2 q=abs(p.xy)-vec2(230.,358.);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-26.;gl_FragColor=vec4(.07,.03,.25,.22*exp(-max(0.,d)*.034)+.13*exp(-max(0.,d)*.14));}`;
  const cacTo = [0, 1, 2].map(i => {
    const g = new T.Group(); canh3d.add(g);
    const m = new T.ShaderMaterial({ uniforms: { im: { value: toGiay(i, to) }, im2: { value: i ? null : toGiay(0, sau) }, tr: { value: 0 }, tm: { value: 0 } }, vertexShader: VR, fragmentShader: `varying vec2 tx;uniform sampler2D im,im2;uniform float tm,tr;void main(){vec4 a=texture2D(im,tx);if(tr>0.)a=mix(a,texture2D(im2,tx),smoothstep(0.,.25,tr*1.25-(1.-tx.y)));if(a.a<.45)discard;float f=exp(-pow(abs(tx.x+tx.y*.62-1.65+.74*sin(tm*1.6)),2.)*54.);gl_FragColor=vec4(a.rgb+f*.1,1.);}` });
    g.add(new T.Mesh(new T.PlaneGeometry(512, 768), m));
    const giu = new T.Group(); giu.position.set(4, 32, 30); giu.scale.set(1.02, 1.02, 0.62); g.add(giu);
    const cc = new T.Group(); giu.add(cc);
    for (let j = 0; j < 4; j++) { const x = new T.Mesh(hinhCanh, mauCanh[(j + i) % 4]); x.rotation.z = (j * P) / 2; cc.add(x); }
    const ghim = new T.Mesh(hinhGhim, mauGhim); ghim.position.z = 70; cc.add(ghim);
    const bong = new T.Mesh(new T.PlaneGeometry(784, 1030), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: VR, fragmentShader: vatBo })); bong.position.set(-3, -17, -2.1); g.add(bong);
    return { g, m, cc, giu };
  });

  /** chỗ của thẻ soạn bài ở thời điểm t: tâm và độ phóng */
  function choThe(t: number) { const vao = ease(t, 2.931, 3.611), z = L.sk * (1 + 0.05 * vao + 0.05 * ease(t, 3.805, 4.51)); return { x: L.S[0], y: L.S[1], z }; }
  function veTo(t: number, n: number) {
    const vao = ease(t, -0.154, 1.06), xoe = spring(t, 0.54, 1.62) * (1 - ease(t, 1.92, 2.56)), dong = ease(t, 1.975, 2.93), th = choThe(t);
    const [hx, hy, hk] = L.to, k0 = L.doc ? 0.74 : 1;
    const x = mix(mix(L.doc ? 0 : 60, hx, vao), th.x - 299 * th.z, dong), y = mix(mix(L.doc ? 60 : 75, hy, vao), th.y, dong);
    const sc = mix(mix(L.doc ? 3.5 : 4.24, hk, vao), 0.655 * th.z, dong), lac = 1 - dong;
    for (const j of [2, 1, 0]) {
      const { g, m, cc, giu } = cacTo[j], sig = [0, 1, -1][j];
      g.visible = !j || xoe > 0.002;
      g.position.set(x + sig * 224 * k0 * xoe * hk, -y - 17 * xoe * (j + 1), j ? -115 - 56 * j : 0);
      g.scale.setScalar(sc * (j ? 0.85 : 1));
      g.rotation.set(0.13 * lac * sin(n * 1.3), 0.17 * sin(n * 1.45 + 0.7) * lac, 0.48 * (1 - vao) + (0.07 + 0.03 * sin(1.2 * n)) * lac - sig * 0.4 * xoe);
      m.uniforms.tm.value = n + j; m.uniforms.tr.value = j ? 0 : s(t, 2.15, 2.85);
      giu.rotation.set(0.16 * sin(n * 1.1 + j) - 0.2, 0.2 + 0.2 * cos(1.3 * n), 0);
      // chong chóng quay nhanh lúc mở phim và lúc cô bấm nút, còn lại quay đều
      cc.rotation.z = -(n * 0.9 + 4.4 * o(t, -0.6, 1.9) + 5 * ease(t, 3.35, 4.3)) + j * 0.7;
    }
    for (const m of mauCanh) m.uniforms.t.value = n;
    cam3(); gl.render(canh3d, cam); c.drawImage(gl.domElement, -L.X, -L.Y, 2 * L.X, 2 * L.Y);
  }
  const cam3 = () => { cam.fov = (2 * Math.atan(L.Y / Z) * 180) / P; cam.aspect = L.W / L.H; cam.updateProjectionMatrix(); };

  // ---------------------------------------------------------------- nền, chữ lớn, gạch chân
  let oLy: HTMLCanvasElement | null = null;
  function nen(col: string) { c.fillStyle = col; c.fillRect(-L.X, -L.Y, 2 * L.X, 2 * L.Y); }
  function nenGiay() { // nền vở ô ly, vẽ sẵn một lần
    if (!oLy) {
      oLy = vai(L.W, L.H); const k = oLy.getContext('2d')!; k.setTransform(L.U, 0, 0, L.U, L.W / 2, L.H / 2); k.fillStyle = MAU.giay; k.fillRect(-L.X, -L.Y, 2 * L.X, 2 * L.Y);
      const b = 54; for (const doc of [true, false]) for (let i = -40; i <= 40; i++) { k.strokeStyle = i % 5 ? '#edeaf8' : '#ddd7f1'; k.lineWidth = 1.4; k.beginPath(); if (doc) { k.moveTo(i * b, -L.Y); k.lineTo(i * b, L.Y); } else { k.moveTo(-L.X, i * b); k.lineTo(L.X, i * b); } k.stroke(); }
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(oLy, 0, 0); c.restore();
  }
  function tungChu(t: string, x: number, y: number, co: number, time: number, t0: number, step: number, col: string, giua: boolean) {
    c.save(); c.font = `700 ${co}px ${DAU}`; c.letterSpacing = `${-0.035 * co}px`; c.fillStyle = col;
    const w = c.measureText(t).width, x0 = giua ? x - w / 2 : x, a = [...t];
    a.forEach((ch, j) => {
      const h = t0 + step * j, m = 1 - spring(time, h, h + 0.725); if (m > 0.998) return;
      c.save(); c.globalAlpha *= cl(1 - m); c.translate(x0 + c.measureText(a.slice(0, j).join('')).width + co * 0.2 * m, y + co * 0.77 * m); c.rotate(m * 0.275); c.fillText(ch, 0, 0); c.restore();
    });
    c.restore(); return { x0, w };
  }
  function gachChan(t: number, x: number, y: number, w: number) {
    const m = o(t, 0.858, 1.474), n = o(t, 1.057, 1.68), k = w / 540; if (m <= 0) return;
    c.save(); c.translate(x, y); c.scale(k, k); c.rotate(-0.03); c.lineCap = 'round'; c.strokeStyle = MAU.do;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(97, -14, 291, -18, 539, -4); c.lineWidth = 14; c.setLineDash([550 * m, 635]); c.stroke();
    c.beginPath(); c.moveTo(437, -2); c.quadraticCurveTo(224, 12, 153, 30); c.lineWidth = 8; c.setLineDash([310 * n, 355]); if (n > 0) c.stroke();
    c.restore();
  }
  function tiaNang(t: number, x: number, y: number, t0: number, r: number, col: string) {
    const a = o(t, t0, t0 + 0.452); if (a === 0 || a === 1) return;
    c.save(); c.globalAlpha *= 1 - a; for (let i = 0; i < 10; i++) { const g = (i * P) / 5, q = r * (0.75 + 0.84 * a); net(c, x + q * cos(g), y + q * sin(g), x + (q + r * 0.47) * cos(g), y + (q + r * 0.47) * sin(g), 7, col); } c.restore();
  }
  function conTro(x: number, y: number, z: number, a: number) {
    c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z);
    const p = new Path2D('M0 0 L7 98 Q8 103 13 99 L35 77 L57 119 L78 108 L54 66 L84 63 Q89 62 85 57 Z');
    c.shadowBlur = 21 * L.U; c.shadowColor = '#1c114746'; c.shadowOffsetY = 9 * L.U; c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineJoin = 'round'; c.stroke(p); c.shadowBlur = c.shadowOffsetY = 0; c.shadowColor = 'transparent'; c.fillStyle = MAU.dam; c.fill(p); c.restore();
  }

  // ---------------------------------------------------------------- cảnh 1, 2: tờ kế hoạch, rồi thẻ soạn bài
  function mo(t: number, n: number) {
    nenGiay();
    if (t < 2.723) {
      const q = ease(t, 1.975, 2.6); c.save(); c.translate(L.doc ? 0 : -q * 700, L.doc ? -q * 420 : 0); c.globalAlpha = 1 - s(t, 2.02, 2.45);
      const { x, y, co, giua } = L.tit; tungChu('Soạn bài', x, y, co, t, 0.364, 0.034, MAU.chu, giua);
      const g = tungChu('xong sớm.', x, y + co * 1.13, co, t, 0.55, 0.036, MAU.chu, giua); gachChan(t, g.x0 + 4, y + co * 1.13 + co * 0.3, g.w * 0.97); c.restore();
    }
    if (t > 2.21) the(t, n); else veTo(t, n);
  }
  function the(t: number, n: number) {
    const q = ease(t, 2.31, 2.961), nhan = s(t, 3.284, 3.413) - s(t, 3.414, 3.58), bam = s(t, 4.212, 4.351) - s(t, 4.351, 4.54), bay = ease(t, 4.344, 4.995);
    const th = choThe(t), px = 202, py = 195, ax = 430, ay = 3;
    if (t < 4.942) {
      c.save(); c.translate(th.x, th.y); c.scale(th.z, th.z);
      c.save(); c.globalAlpha = q; const w = 366 + 683 * spring(t, 2.31, 3.11);
      for (const [d, b, a] of [[40, 103, 0.13], [5, 18, 0.07]]) { c.save(); c.shadowColor = `rgba(29,17,71,${a})`; c.shadowBlur = b * L.U; c.shadowOffsetY = d * L.U; hop(c, -522, -311, w, 622, 44, '#fff'); c.restore(); }
      c.restore();
      c.save(); c.translate(0, 32 * (1 - q)); c.beginPath(); c.rect(-94, -320, 620 * q, 644); c.clip(); c.globalAlpha = q;
      chu(c, 'Kế hoạch ngày', -74, -196, 66, 700, MAU.chu, 'left', DAU, -0.02);
      const sub = `Tuần ${vong.soan.t}, ${vong.soan.n}`; chu(c, sub, -72, -142, vua(c, sub, 546, 32, 500), 500, '#6d6390');
      net(c, -72, -98, 474, -98, 1.6, '#e2ddf2');
      chu(c, 'Số ngày', -72, 17, 38, 600, MAU.chu);
      hop(c, 212, -37, 264, 82, 41, '#f1eefa');
      c.save(); c.translate(ax, ay); c.scale(1 - 0.18 * nhan, 1 - 0.18 * nhan); tron(c, 0, 0, 33, nhan > 0.2 ? MAU.muc : '#fff'); const m = nhan > 0.2 ? '#fff' : MAU.muc; net(c, -11, 0, 11, 0, 4.5, m); net(c, 0, -11, 0, 11, 4.5, m); c.restore();
      net(c, 246, ay, 267, ay, 4.5, '#8f88ab');
      const lan = 4 * o(t, 3.4, 3.86);
      c.save(); c.beginPath(); c.rect(305, -34, 74, 76); c.clip(); for (let j = 0; j < 5; j++) chu(c, String(j + 1), 342, 17 + 72 * (j - lan), 40, 700, MAU.chu, 'center'); c.restore();
      tiaNang(t, ax, ay, 3.418, 41, MAU.do);
      chu(c, 'Đề tài từng ngày', -72, 100, 34, 500, '#6d6390'); chu(c, 'có sẵn', 474, 100, 34, 600, '#1f7a3f', 'right');
      c.restore(); c.restore();
      veTo(t, n);
      c.save(); c.translate(th.x, th.y); c.scale(th.z, th.z);
    } else { c.save(); c.translate(th.x, th.y); c.scale(th.z, th.z); }
    c.save(); c.globalAlpha = s(t, 2.576, 2.84); c.translate(px * (1 - bay), py * (1 - bay)); c.scale(1 - 0.086 * bam, 1 - 0.086 * bam);
    const w = 546 - 409 * bay, h = 119 + 18 * bay; hop(c, -w / 2, -h / 2, w, h, 18 + 50 * bay, MAU.muc);
    c.save(); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 18 + 50 * bay); c.clip(); c.globalAlpha *= 1 - s(t, 4.34, 4.541);
    chu(c, 'Soạn', -26, 16, 46, 600, '#fff', 'right'); chu(c, 'ngày', 26, 16, 46, 600, '#fff'); c.beginPath(); c.rect(-20, -40, 40, 78); c.clip();
    const lan2 = 4 * o(t, 3.43, 3.9); for (let j = 0; j < 5; j++) chu(c, String(j + 1), 0, 16 + 88 * (j - lan2), 46, 700, '#fff', 'center', THAN, 0);
    c.restore(); c.restore();
    const vao = o(t, 2.692, 3.32), di = ease(t, 3.484, 4.176), mat = 1 - s(t, 4.345, 4.559);
    if (vao > 0 && mat > 0) { c.save(); c.globalAlpha = mat; conTro(ax + 10 + 428 * (1 - vao) - 88 * di, ay + 7 + 293 * (1 - vao) + 201 * di + 63 * sin(P * di), (0.74 - 0.136 * (bam + nhan)) * mat, -0.047 - 0.15 * di); c.restore(); }
    c.restore();
    if (t >= 4.389) {
      const r1 = ease(t, 4.344, 4.995), x = mix(th.x + px * th.z, L.S[0], r1), y = mix(th.y + py * th.z, L.S[1], r1), R = Math.hypot(L.X + abs(L.S[0]), L.Y + abs(L.S[1])) + 90;
      [['#ddd5fa', 0], ['#8f7ad8', 1], [MAU.muc, 2]].forEach(([m, i]) => tron(c, x, y, (R - +i * 60) * ease(t, 4.389 + +i * 0.032, 4.987 + +i * 0.018), m as string));
    }
  }

  // ---------------------------------------------------------------- cảnh 3: vòng cả năm học, mỗi chấm một ngày
  const R0 = 252, BR = 50;
  const cham = vong.tuan.flatMap(w => w.ngay.map(d => ({ x: (R0 + d * BR) * sin(w.goc), y: -(R0 + d * BR) * cos(w.goc), d, m: MAU_CD[(w.c - 1) % 10], tuan: w.t })));
  const N = cham.length;
  function demSo(v: number) {
    c.save(); c.beginPath(); c.rect(-220, -112, 440, 172); c.clip(); const co = 178, w = 106, so = String(floor(v)).padStart(3, '0');
    for (let i = 0; i < 3; i++) { c.save(); if (v < 10 ** (2 - i)) c.globalAlpha *= 0.22; chu(c, so[i], w * (i - 1), 44, co, 700, '#fff', 'center', THAN, 0); c.restore(); } c.restore();
    chu(c, 'ngày học', 0, 100, 40, 500, '#d9d0fb', 'center'); chu(c, 'đã có sẵn đề tài', 0, 146, 32, 500, '#d9d0fb', 'center');
  }
  function vongNam(t: number) {
    const zoom = ease(t, 5.416, 6.99), xoay = 1 - zoom, sau = s(t, 5.651, 6.69), [sx, sy] = L.S;
    if (t > 4.98) nen(MAU.muc);
    const dem = 1 + (N + 11) * (s(t, 5.964, 8.417) * 0.73 + ease(t, 6.213, 8.234) * 0.27), thoat = ease(t, 8.551, 9.323), k = 1 + xoay ** 2.37 * 10.62 - 0.045 * sin(P * zoom) + thoat * 0.32;
    if (sau > 0) { c.save(); c.globalAlpha = sau; nen(MAU.dam); const g = c.createRadialGradient(sx, sy, 0, sx, sy, 980); g.addColorStop(0, '#4a35a0'); g.addColorStop(0.5, '#33227a99'); g.addColorStop(1, '#1d114700'); c.fillStyle = g; c.fillRect(-L.X, -L.Y, 2 * L.X, 2 * L.Y); c.restore(); }
    if (t < 6.68) {
      const tat = 1 - s(t, 5.46, 5.97); c.save(); c.translate(sx, sy);
      for (let i = 0; i < 3; i++) { const v = u(t, 4.803 + i * 0.084, 5.739 + i * 0.085); if (v > 0 && v < 1) { c.globalAlpha = 0.68 * (1 - v) * tat; c.beginPath(); c.arc(0, 0, 150 + o(v, 0, 1) * (346 + 68 * i), 0, TAU); c.strokeStyle = '#fff'; c.lineWidth = 3.2; c.stroke(); } }
      c.restore(); tiaNang(t, sx, sy, 4.94, 253, '#fff');
    }
    c.save(); const z = (L.doc ? 1.02 : 0.98) * k * (1 - 0.026 * s(t, 7.41, 8.41) + 0.05 * pulse(t, 8.395));
    c.translate(sx, sy); c.rotate(-2.12 * xoay * zoom + 0.2 * thoat); c.scale(z, z); c.translate(0, R0 * (1 - zoom ** 1.7));
    const hien = s(t, 5.676, 6.092), dau = spring(t, 4.768, 5.391);
    for (let a = 0; a < N; a++) {
      if (a && hien <= 0) break;
      const { x, y, d, m } = cham[a], on = dem - a, len = cl(on * 0.7), no = 1 + 0.5 * exp(-abs(on - 2) * 0.26) * sin((P * len) / 2), goc = 15 + d * 2.7;
      let r = goc * no; r = a ? r * hien : 19 * dau * (1 - zoom) + r * zoom; if (r <= 0.03) continue;
      if (len > 0.02 && on < 6 && a > 1) { c.globalAlpha = 0.28 * cl((N + 6 - dem) / 6); tron(c, x, y, r * 1.8, m); c.globalAlpha = 1; }
      tron(c, x, y, r, len > 0.28 || !a ? m : '#5a46a8'); if (!a) tich(c, x, y, r, o(t, 4.862, 5.277), MAU.dam);
    }
    c.globalAlpha = s(t, 6.198, 6.81) * (1 - s(t, 8.66, 9.12)); if (c.globalAlpha > 0) demSo(min(N, dem + 0.32));
    c.restore();
  }

  // ---------------------------------------------------------------- cảnh 4: xong rồi, giấy bay
  const mauPhieu = [MAU.muc, MAU.vang, MAU.do, MAU.la, MAU.troi, MAU.hong], tenPhieu = ['KẾ HOẠCH\nNGÀY', 'KẾ HOẠCH\nTUẦN', 'SLIDE\nBÀI GIẢNG', 'BẢNG\nĐÁNH GIÁ', 'SOÁT\nGIÁO ÁN', 'CHƯƠNG\nTRÌNH'];
  const giayBay = new T.Scene();
  const anhPhieu = mauPhieu.map((bg, i) => {
    const a = vai(960, 456), k = a.getContext('2d')!; k.scale(3, 3); const fg = i === 0 || i === 2 ? '#fff' : MAU.dam;
    k.save(); hop(k, 0, 0, 320, 152, 10, bg); k.clip(); k.strokeStyle = fg === '#fff' ? '#ffffff2b' : '#1d11471f'; k.lineWidth = 1;
    for (let x = 19; x < 320; x += 19) { k.beginPath(); k.moveTo(x, 0); k.lineTo(x, 152); k.stroke(); } for (let y = 19; y < 152; y += 19) { k.beginPath(); k.moveTo(0, y); k.lineTo(320, y); k.stroke(); }
    const d = tenPhieu[i].split('\n'), co = min(vua(k, d[0], 284, 56, 700, DAU), vua(k, d[1], 284, 56, 700, DAU)); d.forEach((x, j) => chu(k, x, 18, 68 + j * 56, co, 700, fg, 'left', DAU, -0.02));
    k.restore(); const x = new T.CanvasTexture(a); x.anisotropy = 8; return x;
  });
  const cho: [number, number, number, number, number][] = [[-742, -425, -0.48, 1.17, 1], [-185, -470, 0.19, 0.85, 0], [414, -384, 0.4, 1.03, 3], [890, -197, 0.78, 1.5, 0], [739, 325, -0.34, 1.08, 1], [234, 480, -0.48, 0.92, 2], [-364, 433, 0.5, 1.11, 4], [-873, 214, 0.72, 1.27, 2], [-980, -140, -0.57, 0.73, 5], [612, -560, -0.26, 0.92, 4], [-609, 500, -0.48, 0.84, 3]];
  const hinhPhieu = new T.PlaneGeometry(320, 152, 40, 10);
  const phieu = cho.map(([, , , , i]) => {
    const m = new T.Mesh(hinhPhieu, new T.ShaderMaterial({ uniforms: { map: { value: anhPhieu[i] }, tm: { value: 0 } }, side: T.DoubleSide,
      vertexShader: `varying vec2 tx;varying float sang;uniform float tm;void main(){vec3 p=position;float g=sin(tm)*1.14*p.x/160.;float f=p.x/137.*2.6+tm;p.z+=42.*cos(f)+g*p.y*.42;p.y+=17.*sin(.6*f)+cos(tm)*p.x*.05;sang=.89+.114*cos(f-.8)+.087*sin(tm+uv.y*1.44);tx=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform sampler2D map;varying vec2 tx;varying float sang;void main(){vec4 a=texture2D(map,gl_FrontFacing?tx:vec2(1.-tx.x,tx.y));if(a.a<.48)discard;gl_FragColor=vec4(a.rgb*sang+vec3(.12,.12,.2)*smoothstep(.97,1.082,sang),1.);}` })); giayBay.add(m); return m;
  });
  let hat = 2749; const ngau = () => ((hat = (hat * 16807) % 2147483647) / 2147483647);
  const vun = Array.from({ length: 150 }, (_, j) => { const a = j * 2.399; return [cos(a) * (566 + ngau() * 813), sin(a) * (383 + ngau() * 567), 8 + ngau() * 23, 4.6 + ngau() * 7, ngau(), ngau()]; });
  function xong(t: number) {
    const a = ease(t, 8.818, 9.336), kx = L.X / 960, ky = L.Y / 540;
    if (t < 9.36) {
      c.save(); c.translate(L.S[0], L.S[1]); c.rotate(-0.086 * (1 - a)); const rx = L.X + abs(L.S[0]) + 260, ry = L.Y + abs(L.S[1]) + 190;
      for (const j of [2, 1, 0]) { const r = ease(t, 8.826 - 0.014 * j, 9.379 - 0.036 * j); if (r > 0.001) hop(c, -rx * r, -ry * r, 2 * rx * r, 2 * ry * r, min(rx, ry) * r, [MAU.giay, MAU.vang, MAU.hong][j]); }
      c.restore(); if (a > 0.97) { c.globalAlpha = s(a, 0.97, 1); nenGiay(); c.globalAlpha = 1; }
    } else nenGiay();
    if (t < 9.014) return;
    const d = t - 9.014, day = 1 - o(t, 9.098, 9.904), z = (1 + 0.345 * day) * (L.doc ? 0.78 : 1);
    vun.forEach(([x, y, co, v, q, h], i) => {
      const r = o(d, q * 0.212, q * 0.212 + 0.74); if (!r) return;
      const X = x * kx * r * (1 + 0.16 * d * h) + sin(d * 3 + q * 10) * d * 58, Yy = y * ky * r - 215 * d + 137 * d * d;
      if (abs(X) > L.X + 30 || abs(Yy) > L.Y + 30 || (abs(X) < 580 && abs(Yy + 20) < 260 && d > 0.58)) return;
      const m = mauPhieu[i % 6]; c.save(); c.translate(X, Yy); c.rotate(d * v + i); c.scale(r, r * cos(d * v + q * 6)); if (i % 6 === 0) tron(c, 0, 0, co * 0.44, m); else hop(c, -co * 0.5, -co * 0.21, co, co * 0.42, 1, m); c.restore();
    });
    cho.forEach(([x, y0, g, k], i) => {
      const y = L.doc && y0 === 214 ? 350 : y0; // khung dọc: nhường chỗ cho dòng chữ dưới tiêu đề
      const m = phieu[i], j = d - 0.045 * (i % 4), r = o(j, 0, 0.886); m.visible = j > 0;
      m.rotation.set((1 - r) * 2.31 + 0.36 * cos(i + j * 2.9), 0.42 * sin(i * 1.2 + 3.1 * j) + (1 - r) * 3.64, g + (0.25 * sin(3 * j + i) - 0.16 * j) + (1 - r) * i * 0.46);
      m.position.set(x * kx * r + 66 * sin(i + j * 3) * j, -y * ky * r + j * 203 - 137 * j * j, (1 - r) * 431); m.scale.setScalar(max(0.0001, k * (0.9 + 0.08 * cos(j + i)) * r)); m.material.uniforms.tm.value = t * 3.97 + 1.14 * i;
    });
    cam3(); gl.render(giayBay, cam); c.drawImage(gl.domElement, -L.X, -L.Y, 2 * L.X, 2 * L.Y);
    c.save(); c.scale(z, z); c.rotate(-0.026 * day); const g = tungChu('Xong rồi.', 0, L.doc ? -120 : -10, 250, t, 9.051, 0.034, MAU.chu, true); gachChan(t - 8.63, g.x0 + 8, (L.doc ? -120 : -10) + 78, g.w * 0.96); c.restore();
  }

  // ---------------------------------------------------------------- cảnh 5: dải giấy màu quét lên, hiện tên app
  function ket(t: number) {
    const ng = 0.29 * L.X * 2, cao = L.Y * 2 + ng;
    if (t < 11.38) for (const i of [3, 2, 1, 0]) {
      const h = L.Y + ng + 90 - (cao + ng + 420) * ease(t, 10.43 - i * 0.058, 11.383 - i * 0.065); c.beginPath(); c.moveTo(-L.X, h); c.lineTo(L.X, h - ng); c.lineTo(L.X, h + cao * 2); c.lineTo(-L.X, h + cao * 2); c.closePath(); c.fillStyle = [MAU.muc, MAU.troi, MAU.hong, MAU.vang][i]; c.fill();
    } else nen(MAU.muc);
    if (t < 10.846) return;
    const lang = 1 + (1 - ease(t, 10.803, 11.916)) * 0.3, hien = u(t, 10.846, 11.915), dong = L.doc ? ['Trợ lý', 'cô Thảo'] : ['Trợ lý cô Thảo'], co = L.doc ? 210 : 190;
    c.save(); c.translate(0, L.doc ? -90 : -40); c.scale(lang, lang); let i = 0;
    dong.forEach((d, r) => {
      const y = (r - (dong.length - 1) / 2) * co * 1.12 + co * 0.33; c.save(); c.font = `700 ${co}px ${DAU}`; c.letterSpacing = `${-0.035 * co}px`; c.fillStyle = '#fff'; const w = c.measureText(d).width, a = [...d];
      a.forEach((ch, j) => { const q = o(hien, i * 0.035, i * 0.035 + 0.5); i++; if (ch === ' ' || q <= 0) return; c.save(); c.globalAlpha *= q; c.fillText(ch, -w / 2 + c.measureText(a.slice(0, j).join('')).width, y + 120 * (1 - q)); c.restore(); }); c.restore();
    });
    c.restore();
  }

  function motKhung(t: number, n: number) {
    c.setTransform(L.U, 0, 0, L.U, L.W / 2, L.H / 2); c.globalAlpha = 1; c.textBaseline = 'alphabetic';
    if (t < 5) mo(t, n); if (t > 4.758 && t < 9.381) vongNam(t); if (t > 8.78 && t < 11.393) xong(t); if (t > 10.21) ket(t);
  }
  kho.canvas.width = 1;
  return {
    canvas, khung: () => L,
    ve(t, nay = t, mau = 1) {
      if (mau === 1) { c = ra; motKhung(t, nay); return; }
      if (tam.width !== L.W || tam.height !== L.H) { tam.width = L.W; tam.height = L.H; }
      const ns = t > 11.9 ? 2 : mau; c = tamC;
      for (let i = 0; i < ns; i++) { const d = (0.76 * ((i + 0.5) / ns - 0.5)) / 60; motKhung(max(0, t + d), nay + d); ra.setTransform(1, 0, 0, 1, 0, 0); ra.globalAlpha = 1 / (1 + i); ra.drawImage(tam, 0, 0); }
      ra.globalAlpha = 1; c = ra;
    },
    co(w, h, phim, le) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.setSize(w, h, false); } L = tinhKhung(w, h, phim, le); oLy = null; },
    dep() { gl.dispose(); gl.forceContextLoss?.(); },
  };
}
