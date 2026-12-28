import type { Phase } from '../types';
import { Button } from './Button';
import { LogoMark } from './LogoMark';
import { Spinner } from './Spinner';

interface TopBarProps {
  round: number;
  phase: Phase;
  isHumanTurn: boolean;
  pending: boolean;
  currentPlayerName: string;
  onNewGame: () => void;
  onSync: () => void;
}

export function TopBar({
  round,
  phase,
  isHumanTurn,
  pending,
  currentPlayerName,
  onNewGame,
  onSync,
}: TopBarProps) {
  const stageLabel = phase === 'bidding' ? '叫分' : phase === 'playing' ? '出牌' : '已结束';

  let statusText = '本局结束';
  let statusTone: 'turn' | 'waiting' | 'finished' = 'finished';

  if (phase !== 'finished') {
    if (pending) {
      statusText = '等待电脑行动…';
      statusTone = 'waiting';
    } else if (phase === 'bidding') {
      statusText = isHumanTurn ? '轮到你叫分' : `等待${currentPlayerName}叫分…`;
      statusTone = isHumanTurn ? 'turn' : 'waiting';
    } else {
      statusText = isHumanTurn ? '轮到你出牌' : `等待${currentPlayerName}出牌…`;
      statusTone = isHumanTurn ? 'turn' : 'waiting';
    }
  }

  const showSync = !pending && !isHumanTurn && phase !== 'finished';

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand__mark">
          <LogoMark size={36} />
        </div>
        <div className="brand__text">
          <div className="brand__title">斗地主</div>
          <div className="brand__meta">
            单机三人局 · 第 {round} 轮{stageLabel}
          </div>
        </div>
      </div>

      <div className="topbar__actions">
        <div
          className={`status-pill status-pill--${statusTone}`}
          role="status"
          aria-live="polite"
        >
          {statusTone === 'waiting' ? (
            <Spinner size="sm" />
          ) : (
            <span className="status-pill__dot" aria-hidden="true" />
          )}
          <span>{statusText}</span>
        </div>
        {showSync && (
          <Button variant="ghost" size="sm" onClick={onSync}>
            同步
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onNewGame} disabled={pending}>
          新开一局
        </Button>
      </div>
    </header>
  );
}
