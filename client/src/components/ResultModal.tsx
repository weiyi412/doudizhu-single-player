import { getPlayerName } from '../constants';
import type { GameState, PlayerState } from '../types';
import { Button } from './Button';
import { Modal } from './Modal';

interface ResultModalProps {
  open: boolean;
  game: GameState | null;
  human: PlayerState | undefined;
  pending: boolean;
  onRestart: () => void;
  onClose: () => void;
}

export function ResultModal({
  open,
  game,
  human,
  pending,
  onRestart,
  onClose,
}: ResultModalProps) {
  if (!open || !game || !game.winner || !human) return null;

  const { winner } = game;
  const humanIsLandlord = human.isLandlord;
  const humanWon =
    winner.side === 'landlord' ? humanIsLandlord : !humanIsLandlord;
  const winnerName = getPlayerName(winner.playerId, game.players);
  const sideLabel = winner.side === 'landlord' ? '地主获胜' : '农民获胜';
  const handleClose = () => {
    if (!pending) onClose();
  };

  return (
    <Modal open={open} title="对局结束" onClose={handleClose} className="result-modal">
      <div className={`result-modal__hero ${humanWon ? 'is-win' : 'is-loss'}`}>
        <div className="result-modal__medal" aria-hidden="true">
          {humanWon ? '胜' : '负'}
        </div>
        <h3 className="result-modal__headline">{humanWon ? '胜利' : '惜败'}</h3>
        <p className="result-modal__subtitle">{sideLabel}</p>
      </div>

      <dl className="result-modal__facts">
        <div className="result-modal__fact">
          <dt>胜者</dt>
          <dd>{winnerName}</dd>
        </div>
        <div className="result-modal__fact">
          <dt>你的身份</dt>
          <dd>{humanIsLandlord ? '地主' : '农民'}</dd>
        </div>
        <div className="result-modal__fact">
          <dt>结束方式</dt>
          <dd>{winnerName} 出完手牌</dd>
        </div>
      </dl>

      <div className="result-modal__actions">
        <Button variant="secondary" disabled={pending} onClick={handleClose}>
          查看牌桌
        </Button>
        <Button variant="primary" loading={pending} onClick={onRestart}>
          {pending ? '正在洗牌…' : '再来一局'}
        </Button>
      </div>
    </Modal>
  );
}
