import type { BidScore, Phase } from '../types';
import { BidBar } from './BidBar';
import { FinishedBar } from './FinishedBar';
import { PlayBar } from './PlayBar';
import { Spinner } from './Spinner';

interface ActionBarProps {
  phase: Phase;
  isHumanTurn: boolean;
  pending: boolean;
  currentBid: number;
  highestBidderName: string | null;
  selectedCount: number;
  isLeading: boolean;
  onBid: (score: BidScore) => void;
  onPlay: () => void;
  onPass: () => void;
  onRestart: () => void;
}

export function ActionBar({
  phase,
  isHumanTurn,
  pending,
  currentBid,
  highestBidderName,
  selectedCount,
  isLeading,
  onBid,
  onPlay,
  onPass,
  onRestart,
}: ActionBarProps) {
  let hint = '本局结束';
  let subHint: string | null = '可查看结果或再来一局';
  let busy = false;

  if (phase === 'bidding') {
    subHint = null;
    if (pending) {
      busy = true;
      hint = '电脑思考中…';
    } else if (!isHumanTurn) {
      busy = true;
      hint = '等待电脑叫分…';
    } else if (currentBid > 0) {
      hint = `请选择叫分 · 当前最高 ${currentBid} 分${highestBidderName ? `（${highestBidderName}）` : ''}`;
    } else {
      hint = '请选择叫分 · 目前无人叫分';
    }
  } else if (phase === 'playing') {
    if (pending) {
      busy = true;
      hint = '电脑思考中…';
      subHint = null;
    } else if (!isHumanTurn) {
      busy = true;
      hint = '等待电脑出牌…';
      subHint = null;
    } else if (isLeading) {
      hint = '你是首出，必须出牌';
      subHint = '请选择要出的牌';
    } else {
      hint = '请出能压过上一手的牌';
      subHint = '或选择不出';
    }
  }

  return (
    <footer className="action-bar" aria-label="操作区">
      <div className="action-bar__hint">
        {busy && <Spinner size="sm" />}
        <div>
          <div className="action-bar__hint-main" aria-live="polite">
            {hint}
          </div>
          {subHint && <div className="action-bar__hint-sub">{subHint}</div>}
        </div>
      </div>

      <div className="action-bar__controls">
        {phase === 'bidding' && (
          <BidBar
            currentBid={currentBid}
            disabled={!isHumanTurn}
            pending={pending}
            onBid={onBid}
          />
        )}
        {phase === 'playing' && (
          <PlayBar
            selectedCount={selectedCount}
            isLeading={isLeading}
            disabled={!isHumanTurn}
            pending={pending}
            onPlay={onPlay}
            onPass={onPass}
          />
        )}
        {phase === 'finished' && <FinishedBar pending={pending} onRestart={onRestart} />}
      </div>
    </footer>
  );
}
