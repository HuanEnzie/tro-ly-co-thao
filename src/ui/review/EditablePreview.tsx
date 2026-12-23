import { useMemo } from 'react';
import CellEditor from '../../editor/CellEditor';
import type { PreviewFocus, PreviewHighlight } from '../../editor/DocPreview';
import { useSession } from '../session';
import type { Issue } from '../../engine/types';
import type { Item } from '../types';

export interface PreviewProps {
  item: Item;
  /** lỗi đang chọn ở danh sách: cuộn tới và tô sáng chỗ đó */
  activeIssue: Issue | null;
  /** tăng mỗi lần bấm một lỗi, kể cả bấm lại lỗi đang chọn */
  pickNonce?: number;
}

/**
 * Xem file Word thật + sửa tay theo ô, cạnh danh sách lỗi.
 * Lỗi → tô nền theo mức; bấm một lỗi → cuộn tới chỗ đó; Lưu một ô → ghi vào bản “(sửa tay)” và soát lại.
 */
export default function EditablePreview({ item, activeIssue, pickNonce = 0 }: PreviewProps) {
  const { luuTay } = useSession();
  const issues = useMemo(() => [...item.report.issues, ...(item.ai?.issues ?? [])], [item]);
  const highlights = useMemo<PreviewHighlight[]>(
    () => issues.filter(i => i.found && i.found.length > 1).map(i => ({ text: i.found!, level: i.level })),
    [issues],
  );
  const focus = useMemo<PreviewFocus | null>(
    () => (activeIssue?.found ? { found: activeIssue.found, nonce: pickNonce } : null),
    [activeIssue, pickNonce],
  );

  return (
    <div className="edit-frame">
      <CellEditor
        gon
        khoa={() => item.hash}
        data={item.data}
        fileName={item.name}
        highlights={highlights}
        focus={focus}
        onChange={(data, name) => luuTay(item, name, data)}
      />
    </div>
  );
}
