import { Button } from './Button';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  pending,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title="新开一局"
      onClose={pending ? () => undefined : onCancel}
      dismissible={!pending}
      className="confirm-dialog"
    >
      <p className="confirm-dialog__message">当前对局进度将丢失，确定重新开始？</p>
      <div className="confirm-dialog__actions">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          取消
        </Button>
        <Button variant="primary" loading={pending} onClick={onConfirm}>
          新开一局
        </Button>
      </div>
    </Modal>
  );
}
