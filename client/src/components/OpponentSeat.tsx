import { formatCompactEvent } from '../constants';
import type { GameEvent, Phase, PlayerState } from '../types';
import { Badge } from './Badge';
import { Spinner } from './Spinner';

interface OpponentSeatProps {
  player: PlayerState;
  phase: Phase;
  identityKnown: boolean;
  isCurrent: boolean;
  pending: boolean;
  event?: GameEvent;
}

export function OpponentSeat({
  player,
  phase,
  identityKnown,
  isCurrent,
  pending,
  event,
}: OpponentSeatProps) {
  const identity = !identityKnown ? '身份待定' : player.isLandlord ? '地主' : '农民';
  const identityTone = !identityKnown ? 'neutral' : player.isLandlord ? 'gold' : 'green';
  const avatarLetter = player.name.replace('电脑', '').trim().slice(0, 1) || player.id.slice(-1);

  let bubbleText = phase === 'bidding' ? '等待叫分' : phase === 'playing' ? '等待出牌' : '本局结束';
  if (event) {
    bubbleText = formatCompactEvent(event);
  }
  if (pending && isCurrent) {
    bubbleText = '思考中…';
  }

  return (
    <aside
      className={`opponent-seat ${isCurrent ? 'is-current' : ''}`.trim()}
      data-player-id={player.id}
      aria-label={`${player.name}，${identity}，剩 ${player.handCount} 张牌`}
    >
      {isCurrent && (
        <span className="opponent-seat__turn-tag">
          {pending ? <Spinner size="sm" /> : <span className="opponent-seat__pulse" aria-hidden="true" />}
          {pending ? '思考中' : '行动中'}
        </span>
      )}

      <div className={`opponent-seat__avatar ${player.isLandlord ? 'is-landlord' : ''}`.trim()}>
        <span>{avatarLetter}</span>
      </div>

      <div className="opponent-seat__identity">
        <h2 className="opponent-seat__name">{player.name}</h2>
        <div className="opponent-seat__badges">
          <Badge tone={identityTone}>{identity}</Badge>
          <Badge tone="neutral">AI</Badge>
        </div>
      </div>

      <div className="opponent-seat__count">
        <span className="opponent-seat__count-number">{player.handCount}</span>
        <span className="opponent-seat__count-label">张手牌</span>
      </div>

      <div className="opponent-seat__bubble" aria-live="polite">
        <span className="opponent-seat__bubble-label">最近动作</span>
        <span className="opponent-seat__bubble-text">{bubbleText}</span>
      </div>
    </aside>
  );
}
