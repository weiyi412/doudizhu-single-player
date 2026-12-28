import { Button } from './Button';

interface FinishedBarProps {
  pending: boolean;
  onRestart: () => void;
}

export function FinishedBar({ pending, onRestart }: FinishedBarProps) {
  return (
    <div className="finished-bar action-controls" role="group" aria-label="结束操作">
      <Button variant="primary" loading={pending} onClick={onRestart}>
        {pending ? '正在洗牌…' : '再来一局'}
      </Button>
    </div>
  );
}
