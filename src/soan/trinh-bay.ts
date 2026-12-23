/** Chỉnh cách trình bày các bảng dài của Chương trình học / KHGD chủ đề sau khi dựng bằng kho/docx-lite. */
import { doan } from '../kho/docx-lite';

/** dòng tiêu đề bảng lặp lại ở mỗi trang và không nằm trơ cuối trang; ngatHang: hàng nội dung cao được chảy sang trang sau */
export function lapTieuDe(bang: string, soHang: number, ngatHang = false): string {
  let i = 0;
  return bang.replace(/<w:tr>.*?<\/w:tr>/gs, tr => {
    if (i++ < soHang) return tr.replace('<w:cantSplit/>', '<w:cantSplit/><w:tblHeader/>').replace(/<w:pPr>/g, '<w:pPr><w:keepNext/>');
    return ngatHang ? tr.replace('<w:trPr><w:cantSplit/></w:trPr>', '') : tr;
  });
}

/** chỗ “[Cô điền: …]” tô vàng như KH ngày để cô dễ thấy */
export function toVang(xml: string): string {
  return xml.replace(/<w:r>(?:<w:rPr>((?:(?!<\/w:rPr>).)*)<\/w:rPr>)?<w:t xml:space="preserve">([^<]*\[Cô điền[^<]*)<\/w:t><\/w:r>/g, (_, rpr: string | undefined, chu: string) =>
    chu.split(/(\[Cô điền[^\]]*\])/).filter(Boolean).map(s => {
      const pr = rpr ?? '', vang = s.startsWith('[Cô điền');
      // thứ tự trong rPr: b, i, …, sz, szCs, highlight
      return `<w:r>${pr || vang ? `<w:rPr>${pr}${vang ? '<w:highlight w:val="yellow"/>' : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${s}</w:t></w:r>`;
    }).join(''));
}

/** Word bắt buộc có một đoạn sau bảng cuối; để cỡ chữ thường thì hay đẻ thêm một trang trắng */
export const KET = doan('', { after: 0, size: 2 }).replace('<w:spacing w:after="0"/>', '<w:spacing w:after="0" w:line="20" w:lineRule="exact"/>');
