import { getPlayerName } from '../constants';
import type { GameState } from '../types';
import { BottomCards } from './BottomCards';
import { EventFeed } from './EventFeed';
import { TableArea } from './TableArea';

interface CenterAreaProps {
  game: GameState;
  isHumanTurn: boolean;
}

export function CenterArea({ game, isHumanTurn }: CenterAreaProps) {
  const landlordName = game.landlordId
    ? getPlayerName(game.landlordId, game.players)
    : null;

  return (
    <section className="center-area" aria-label="牌桌中央">
      <BottomCards cards={game.bottomCards} landlordName={landlordName} />
      <TableArea game={game} isHumanTurn={isHumanTurn} />
      <EventFeed game={game} />
    </section>
  );
}
