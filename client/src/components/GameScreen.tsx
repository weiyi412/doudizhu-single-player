import { useEffect, useState } from 'react';
import { getPlayerName, HUMAN_ID } from '../constants';
import { useGameStore } from '../store/gameStore';
import type { GameEvent } from '../types';
import { ActionBar } from './ActionBar';
import { CenterArea } from './CenterArea';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorScreen } from './ErrorScreen';
import { HandArea } from './HandArea';
import { LoadingScreen } from './LoadingScreen';
import { OpponentSeat } from './OpponentSeat';
import { ResultModal } from './ResultModal';
import { ToastRegion } from './Toast';
import { TopBar } from './TopBar';

export function GameScreen() {
  const game = useGameStore((state) => state.game);
  const status = useGameStore((state) => state.status);
  const errorKind = useGameStore((state) => state.errorKind);
  const initialError = useGameStore((state) => state.initialError);
  const pending = useGameStore((state) => state.pending);
  const actionError = useGameStore((state) => state.actionError);
  const notice = useGameStore((state) => state.notice);
  const selected = useGameStore((state) => state.selected);
  const resultOpen = useGameStore((state) => state.resultOpen);
  const createGame = useGameStore((state) => state.createGame);
  const startNewGame = useGameStore((state) => state.startNewGame);
  const syncGame = useGameStore((state) => state.syncGame);
  const bid = useGameStore((state) => state.bid);
  const playSelected = useGameStore((state) => state.playSelected);
  const pass = useGameStore((state) => state.pass);
  const toggleCard = useGameStore((state) => state.toggleCard);
  const setResultOpen = useGameStore((state) => state.setResultOpen);
  const dismissError = useGameStore((state) => state.dismissError);
  const dismissNotice = useGameStore((state) => state.dismissNotice);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    void createGame();
  }, [createGame]);

  if (status !== 'ready' || !game) {
    if (status === 'error') {
      const expired = errorKind === 'expired';
      return (
        <ErrorScreen
          title={expired ? '对局已失效' : '无法创建对局'}
          message={
            initialError ??
            (expired ? '对局已失效，请新开一局' : '无法连接服务，请稍后重试')
          }
          actionLabel={expired ? '新开一局' : '重新尝试'}
          onAction={() => {
            void createGame();
          }}
        />
      );
    }
    return <LoadingScreen />;
  }

  const human = game.players.find((player) => player.id === HUMAN_ID);
  const humanHand = human?.hand ?? [];
  const isHumanTurn = game.phase !== 'finished' && game.currentPlayerId === HUMAN_ID;
  const currentPlayerName = getPlayerName(game.currentPlayerId, game.players);
  const identity =
    game.landlordId === null || !human
      ? '身份待定'
      : human.isLandlord
        ? '地主'
        : '农民';
  const activeOpponentId = pending ? 'player-1' : game.currentPlayerId;

  const latestEventByPlayer = new Map<string, GameEvent>();
  for (const event of game.events) {
    if ('playerId' in event) {
      latestEventByPlayer.set(event.playerId, event);
    }
  }

  const leftPlayer = game.players.find((player) => player.id === 'player-1');
  const rightPlayer = game.players.find((player) => player.id === 'player-2');
  const validSelected = selected.filter(
    (index) => index >= 0 && index < humanHand.length,
  );
  const selectedCount = validSelected.length;

  const handleNewGame = () => {
    if (pending) return;
    if (game.phase === 'finished') {
      void startNewGame();
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmNewGame = () => {
    setConfirmOpen(false);
    void startNewGame();
  };

  const handleRestart = () => {
    void startNewGame();
  };

  return (
    <div className="game-screen">
      <TopBar
        round={game.round}
        phase={game.phase}
        isHumanTurn={isHumanTurn}
        pending={pending}
        currentPlayerName={currentPlayerName}
        onNewGame={handleNewGame}
        onSync={() => {
          void syncGame();
        }}
      />

      <main className="table-layout">
        {leftPlayer && (
          <OpponentSeat
            player={leftPlayer}
            phase={game.phase}
            identityKnown={game.landlordId !== null}
            isCurrent={activeOpponentId === leftPlayer.id}
            pending={pending}
            event={latestEventByPlayer.get(leftPlayer.id)}
          />
        )}

        <CenterArea game={game} isHumanTurn={isHumanTurn} />

        {rightPlayer && (
          <OpponentSeat
            player={rightPlayer}
            phase={game.phase}
            identityKnown={game.landlordId !== null}
            isCurrent={activeOpponentId === rightPlayer.id}
            pending={pending}
            event={latestEventByPlayer.get(rightPlayer.id)}
          />
        )}
      </main>

      <HandArea
        hand={humanHand}
        selected={validSelected}
        disabled={!isHumanTurn || pending || game.phase !== 'playing'}
        pending={pending}
        identity={identity}
        onToggle={toggleCard}
      />

      <ActionBar
        phase={game.phase}
        isHumanTurn={isHumanTurn}
        pending={pending}
        currentBid={game.bidding.currentBid}
        highestBidderName={
          game.bidding.highestBidderId
            ? getPlayerName(game.bidding.highestBidderId, game.players)
            : null
        }
        selectedCount={selectedCount}
        isLeading={game.lastPlay === null}
        onBid={(score) => {
          void bid(score);
        }}
        onPlay={() => {
          void playSelected();
        }}
        onPass={() => {
          void pass();
        }}
        onRestart={handleRestart}
      />

      <ResultModal
        open={resultOpen}
        game={game}
        human={human}
        pending={pending}
        onRestart={handleRestart}
        onClose={() => setResultOpen(false)}
      />

      <ConfirmDialog
        open={confirmOpen}
        pending={pending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmNewGame}
      />

      <ToastRegion
        error={actionError}
        notice={notice}
        onDismissError={dismissError}
        onDismissNotice={dismissNotice}
      />
    </div>
  );
}
