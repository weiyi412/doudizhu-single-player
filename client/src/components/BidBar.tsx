import type { BidScore } from '../types';
import { Button } from './Button';

interface BidBarProps {
  currentBid: number;
  disabled: boolean;
  pending: boolean;
  onBid: (score: BidScore) => void;
}

const SCORES: BidScore[] = [0, 1, 2, 3];

export function BidBar({ currentBid, disabled, pending, onBid }: BidBarProps) {
  return (
    <div className="bid-bar action-controls" role="group" aria-label="叫分操作">
      {SCORES.map((score) => {
        const tooLow = score > 0 && score <= currentBid;
        return (
          <Button
            key={score}
            variant="choice"
            className={score === 3 ? 'bid-button--high' : ''}
            disabled={disabled || pending || tooLow}
            onClick={() => onBid(score)}
          >
            {score === 0 ? '不叫' : `${score} 分`}
          </Button>
        );
      })}
    </div>
  );
}
