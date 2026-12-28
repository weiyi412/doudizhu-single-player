import { useState } from 'react';
import { formatEventDescription, getPlayerName } from '../constants';
import type { GameState } from '../types';

interface EventFeedProps {
  game: GameState;
}

export function EventFeed({ game }: EventFeedProps) {
  const [open, setOpen] = useState(true);
  const recentEvents = game.events.slice(-5);
  const nameOf = (playerId: string) => getPlayerName(playerId, game.players);

  return (
    <details
      className="event-feed"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="event-feed__summary">
        <span>行动日志</span>
        <span className="event-feed__hint">最近 {recentEvents.length} 条</span>
      </summary>
      {recentEvents.length === 0 ? (
        <p className="event-feed__empty">暂无行动记录</p>
      ) : (
        <ol className="event-feed__list">
          {recentEvents.map((event) => (
            <li key={event.seq} className="event-feed__item">
              <span className="event-feed__seq">#{event.seq}</span>
              <span>{formatEventDescription(event, nameOf)}</span>
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}
