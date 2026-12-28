import { getPatternLabel, getPlayerName } from '../constants';
import type { GameState } from '../types';
import { Badge } from './Badge';
import { PlayingCard } from './PlayingCard';

interface TableAreaProps {
  game: GameState;
  isHumanTurn: boolean;
}

export function TableArea({ game, isHumanTurn }: TableAreaProps) {
  const currentPlayerName = getPlayerName(game.currentPlayerId, game.players);

  if (game.phase === 'bidding') {
    const highestBidderName = game.bidding.highestBidderId
      ? getPlayerName(game.bidding.highestBidderId, game.players)
      : null;

    return (
      <section className="table-area table-area--empty" aria-live="polite">
        <div className="table-area__empty-mark" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <p className="table-area__empty-title">叫分中</p>
        <p className="table-area__empty-subtitle">出牌尚未开始</p>
        <div className="table-area__bid-summary">
          {highestBidderName && game.bidding.currentBid > 0
            ? `${highestBidderName} 当前最高 ${game.bidding.currentBid} 分`
            : '目前无人叫分'}
        </div>
      </section>
    );
  }

  if (!game.lastPlay) {
    const title =
      game.phase === 'finished' ? '本局结束' : isHumanTurn ? '请首出' : '等待首出';
    const subtitle =
      game.phase === 'finished'
        ? '对局已结束'
        : isHumanTurn
          ? '你先出牌，必须出牌'
          : `${currentPlayerName} 将首先出牌`;

    return (
      <section className="table-area table-area--empty" aria-live="polite">
        <div className="table-area__empty-mark" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <p className="table-area__empty-title">{title}</p>
        <p className="table-area__empty-subtitle">{subtitle}</p>
      </section>
    );
  }

  const actorName = getPlayerName(game.lastPlay.playerId, game.players);
  const patternLabel = getPatternLabel(game.lastPlay.pattern);

  return (
    <section className="table-area" aria-live="polite">
      <div className="table-area__header">
        <span className="table-area__eyebrow">最近一手</span>
        <span className="table-area__actor">{actorName}</span>
        <Badge tone="gold">{patternLabel}</Badge>
      </div>

      <div className="table-area__cards" aria-label={`${actorName} 出了 ${game.lastPlay.cards.join(' ')}`}>
        {game.lastPlay.cards.map((card, index) => (
          <PlayingCard key={`${card}-${index}`} value={card} size="table" />
        ))}
      </div>

      {game.passCount > 0 && (
        <div className="table-area__pass">连续 {game.passCount} 人不出</div>
      )}
    </section>
  );
}
