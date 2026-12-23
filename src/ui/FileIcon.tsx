/** biểu tượng loại file: Word (W xanh), Excel (X xanh lá), PDF (đỏ), khác (xám) — để cô nhìn là phân biệt */
export type KieuIcon = 'docx' | 'xlsx' | 'pptx' | 'pdf' | 'khac';

export const kieuTuTen = (ten: string): KieuIcon =>
  /\.docx?$/i.test(ten) ? 'docx' : /\.xlsx?$/i.test(ten) ? 'xlsx' : /\.pptx?$/i.test(ten) ? 'pptx' : /\.pdf$/i.test(ten) ? 'pdf' : 'khac';

const MAU: Record<KieuIcon, { nen: string; dam: string; chu: string }> = {
  docx: { nen: '#2b579a', dam: '#1e3f73', chu: 'W' },
  pptx: { nen: '#c43e1c', dam: '#8f2c13', chu: 'P' },
  xlsx: { nen: '#217346', dam: '#165231', chu: 'X' },
  pdf: { nen: '#d93025', dam: '#a52219', chu: 'PDF' },
  khac: { nen: '#8a8f98', dam: '#646a73', chu: '?' },
};

export default function FileIcon({ loai, size = 40 }: { loai: KieuIcon; size?: number }) {
  const m = MAU[loai];
  return (
    <svg className="ficon" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {/* tờ giấy gấp góc */}
      <path d="M11 3h14l9 9v23a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="#fff" stroke="#d5d9df" />
      <path d="M25 3v7a2 2 0 0 0 2 2h7" fill="#eef0f3" stroke="#d5d9df" />
      {loai === 'xlsx' && <path d="M17 19h13M17 24h13M17 29h13M23 15v17" stroke={m.nen} strokeOpacity=".35" />}
      {loai === 'docx' && <path d="M18 18h12M18 22h12M18 26h12M18 30h9" stroke={m.nen} strokeOpacity=".35" strokeLinecap="round" />}
      {/* ô màu có chữ */}
      <rect x="3" y="12" width={loai === 'pdf' ? 22 : 18} height="18" rx="3" fill={m.nen} />
      <rect x="3" y="27" width={loai === 'pdf' ? 22 : 18} height="3" rx="1.5" fill={m.dam} />
      <text x={loai === 'pdf' ? 14 : 12} y="25.5" textAnchor="middle" fontFamily="Segoe UI, Arial, sans-serif" fontWeight="800" fontSize={loai === 'pdf' ? 8.5 : 12} fill="#fff">{m.chu}</text>
    </svg>
  );
}
