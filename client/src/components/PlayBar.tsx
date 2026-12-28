import { Button } from './Button';

interface PlayBarProps {
  selectedCount: number;
  isLeading: boolean;
  disabled: boolean;
  pending: boolean;
  onPlay: () => void;
  onPass: () => void;
}

export function PlayBar({
  selectedCount,
  isLeading,
  disabled,
  pending,
  onPlay,
  onPass,
}: PlayBarProps) {
  const playDisabled = disabled || pending || selectedCount === 0;
  const passDisabled = disabled || pending || isLeading;

  return (
    <div className="play-bar action-controls" role="group" aria-label="出牌操作">
      <Button
        variant="secondary"
        disabled={passDisabled}
        title={isLeading ? '你是首出，必须出牌' : undefined}
        onClick={onPass}
      >
        不出
      </Button>
      <Button variant="primary" disabled={playDisabled} onClick={onPlay}>
        {selectedCount > 0 ? `出牌（已选 ${selectedCount} 张）` : '出牌'}
      </Button>
    </div>
  );
}
