/**
 * Bản mới lên máy chủ thì cô được bản mới, mà không mất chữ đang gõ và không gặp trang trắng.
 *  - Trang nạp sau bị thiếu file (bản cũ đã xoá trên máy chủ): tự tải lại một lần nếu không có việc dở, còn dở thì để cô bấm.
 *  - App nằm sẵn ở màn hình chính, mở lại sau một lúc: có bản mới thì đổi luôn trước khi cô làm gì.
 */
import { Component, useEffect, useRef, type ReactNode } from 'react';
import { useChat, type TinGui } from './ui/chat';
import { useSession } from './ui/session';

const K_TAI = 'tlct.taiLai', K_NHAP = 'tlct.nhapDo';
const doc = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const ghi = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); return true; } catch { return false; } };

/** ô cô đã gõ (ngoài ô chat): còn trên màn hình và còn chữ thì coi là việc dở */
const oDaGo = new Set<Element>();
/** ChatProvider / SessionProvider có đang giữ việc dở không */
let banViec = () => false;
const coViecDo = () => {
  for (const o of oDaGo) if (!o.isConnected) oDaGo.delete(o);
  return banViec() || [...oDaGo].some(o => (o as HTMLInputElement).value || o.textContent);
};

let dangTai = false;
/** tải lại một lần (không lặp trong 1 phút) khi máy chủ trả lời được; trả false nếu không tải lại */
async function taiLai(): Promise<boolean> {
  if (Date.now() - Number(doc(K_TAI) ?? 0) < 60_000 || !ghi(K_TAI, String(Date.now()))) return false;
  const co = await fetch(window.location.pathname, { cache: 'reload' }).then(r => r.ok).catch(() => false);
  if (co) { dangTai = true; window.location.reload(); }
  return co;
}

const thieuFile = (e: unknown) => /dynamically imported module|Importing a module script failed|error loading dynamically|preload CSS|MIME type|chưa mở được/i.test(String((e as Error)?.message));

if (import.meta.env.PROD) {
  document.addEventListener('input', e => { const t = e.target as HTMLElement; if (t.matches('textarea, input[type=text], [contenteditable]')) oDaGo.add(t); }, true);
  // nút nào nạp thêm phần mềm mà hỏng thì báo bằng tiếng Việt thay cho câu lỗi của trình duyệt
  window.addEventListener('vite:preloadError', e => {
    (e as Event & { payload: Error }).payload.message = 'Phần này chưa mở được vì mạng yếu hoặc trợ lý vừa có bản mới. Cô xem lại mạng, tải lại trang rồi làm lại nhé.';
  });
}

/** một trang hỏng không kéo cả app thành trang trắng */
export class ChanLoi extends Component<{ children: ReactNode }, { loi: unknown; tai: boolean }> {
  state = { loi: null as unknown, tai: false };
  static getDerivedStateFromError(loi: unknown) { return { loi }; }
  componentDidCatch(loi: unknown) {
    if (!thieuFile(loi) || coViecDo()) return;
    this.setState({ tai: true });
    void taiLai().then(co => { if (!co) this.setState({ tai: false }); });
  }
  render() {
    if (!this.state.loi) return this.props.children;
    if (this.state.tai || dangTai) return <p className="note trang">Đang lấy bản mới…</p>;
    return (
      <div className="trang" role="alert">
        <h1>{thieuFile(this.state.loi) ? 'Trang này chưa mở được' : 'Trang này bị trục trặc'}</h1>
        <p className="note">{thieuFile(this.state.loi) ? 'Mạng yếu hoặc trợ lý vừa có bản mới. Chữ cô đang nhắn cho em vẫn được giữ.' : 'Cô tải lại giúp em. File và các việc đã lưu của cô vẫn còn.'}</p>
        <div className="hanh"><button className="btn primary" onClick={() => window.location.reload()}>Tải lại</button></div>
      </div>
    );
  }
}

/** đặt trong ChatProvider: giữ tin đang nhắn dở qua lần tải lại, và đổi sang bản mới lúc cô vừa quay lại */
export function CapNhat() {
  const { nhap, kem, trich, busy, cho, setNhap, themKem, setTrich } = useChat();
  const { items, busy: dangSoat } = useSession();
  const luc = useRef({ busy, cho, items, dangSoat });
  luc.current = { busy, cho, items, dangSoat };
  useEffect(() => { banViec = () => { const v = luc.current; return v.busy || !!v.cho || v.dangSoat || v.items.length > 0; }; return () => { banViec = () => false; }; }, []);

  // lấy lại tin nhắn dở của lần trước (tải lại trang, máy tự đóng thẻ)
  const daLay = useRef(false);
  useEffect(() => {
    if (daLay.current) return;
    daLay.current = true;
    const s = doc(K_NHAP);
    if (!s) return;
    const t = JSON.parse(s) as TinGui;
    if (t.text) setNhap(t.text);
    t.kem.forEach(themKem);
    if (t.trich) setTrich(t.trich);
  }, [setNhap, themKem, setTrich]);
  const dau = useRef(true);
  useEffect(() => {
    if (dau.current) { dau.current = false; return; }
    ghi(K_NHAP, nhap || kem.length || trich ? JSON.stringify({ text: nhap, kem, trich } satisfies TinGui) : null);
  }, [nhap, kem, trich]);

  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!import.meta.env.PROD || !sw) return;
    let coMoi = false, anLuc = 0, moLuc = 0;
    const cu = !!sw.controller;
    // vừa mở lại (dưới 8 giây, chưa chạm vào đâu) và không có việc dở
    const doi = () => { if (coMoi && moLuc && Date.now() - moLuc < 8000 && !coViecDo()) void taiLai(); };
    const cham = () => { moLuc = 0; };
    const banMoi = () => { if (cu) { coMoi = true; doi(); } };
    const hien = () => {
      if (document.visibilityState === 'hidden') { anLuc = Date.now(); return; }
      if (!anLuc || Date.now() - anLuc < 5 * 60_000) return;
      moLuc = Date.now();
      if (coMoi) doi(); else void sw.getRegistration().then(r => r?.update()).catch(() => undefined);
    };
    sw.addEventListener('controllerchange', banMoi);
    document.addEventListener('visibilitychange', hien);
    window.addEventListener('pointerdown', cham, true);
    window.addEventListener('keydown', cham, true);
    return () => { sw.removeEventListener('controllerchange', banMoi); document.removeEventListener('visibilitychange', hien); window.removeEventListener('pointerdown', cham, true); window.removeEventListener('keydown', cham, true); };
  }, []);
  return null;
}
