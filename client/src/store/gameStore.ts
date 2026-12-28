import { create } from 'zustand';
import * as gameApi from '../api';
import { toApiError } from '../api';
import { HUMAN_ID } from '../constants';
import type { BidScore, GameState } from '../types';

export interface ActionError {
  code?: string;
  message: string;
}

export type UiStatus = 'idle' | 'loading' | 'ready' | 'error';
export type BlockingErrorKind = 'create' | 'expired' | null;

interface GameStore {
  game: GameState | null;
  status: UiStatus;
  errorKind: BlockingErrorKind;
  initialError: string | null;
  pending: boolean;
  actionError: ActionError | null;
  notice: string | null;
  selected: number[];
  resultOpen: boolean;

  createGame: () => Promise<void>;
  startNewGame: () => Promise<void>;
  syncGame: () => Promise<void>;
  bid: (score: BidScore) => Promise<void>;
  playSelected: () => Promise<void>;
  pass: () => Promise<void>;
  toggleCard: (index: number) => void;
  clearSelection: () => void;
  dismissError: () => void;
  dismissNotice: () => void;
  setResultOpen: (open: boolean) => void;
}

export const useGameStore = create<GameStore>((set, get) => {
  const applySuccessfulGame = (next: GameState, clearSelection: boolean): void => {
    set({
      game: next,
      status: 'ready',
      errorKind: null,
      initialError: null,
      pending: false,
      ...(clearSelection ? { selected: [] } : {}),
      ...(next.phase === 'finished' ? { resultOpen: true } : {}),
    });
  };

  const refresh = async (silent: boolean): Promise<void> => {
    const current = get();
    if (!current.game || current.pending) return;

    const gameId = current.game.id;
    set({ pending: true });

    try {
      const next = await gameApi.getGame(gameId);
      set({
        game: next,
        status: 'ready',
        errorKind: null,
        initialError: null,
        pending: false,
        selected: [],
        resultOpen: next.phase === 'finished',
      });
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'GAME_NOT_FOUND') {
        set({
          game: null,
          status: 'error',
          errorKind: 'expired',
          initialError: apiError.message,
          pending: false,
          selected: [],
          resultOpen: false,
          actionError: null,
          notice: null,
        });
        return;
      }

      set({
        pending: false,
        ...(silent
          ? {}
          : { actionError: { code: apiError.code, message: apiError.message } }),
      });
    }
  };

  const handleActionError = async (error: unknown): Promise<void> => {
    const apiError = toApiError(error);

    if (apiError.code === 'GAME_NOT_FOUND') {
      set({
        game: null,
        status: 'error',
        errorKind: 'expired',
        initialError: apiError.message,
        pending: false,
        selected: [],
        resultOpen: false,
        actionError: null,
        notice: null,
      });
      return;
    }

    set({
      pending: false,
      actionError: { code: apiError.code, message: apiError.message },
    });

    if (
      apiError.code === 'INVALID_CARD_TYPE' ||
      apiError.code === 'CANNOT_BEAT' ||
      apiError.code === 'NETWORK_ERROR'
    ) {
      return;
    }

    await refresh(true);
  };

  return {
    game: null,
    status: 'idle',
    errorKind: null,
    initialError: null,
    pending: false,
    actionError: null,
    notice: null,
    selected: [],
    resultOpen: false,

    createGame: async () => {
      const { status, game } = get();
      if (status === 'loading' || status === 'ready' || game) return;

      set({
        status: 'loading',
        errorKind: null,
        initialError: null,
        pending: false,
        actionError: null,
        notice: null,
        selected: [],
        resultOpen: false,
      });

      try {
        const next = await gameApi.createGame();
        set({
          game: next,
          status: 'ready',
          errorKind: null,
          initialError: null,
          pending: false,
          selected: [],
          resultOpen: false,
        });
      } catch (error) {
        const apiError = toApiError(error);
        set({
          game: null,
          status: 'error',
          errorKind: 'create',
          initialError: apiError.message,
          pending: false,
          selected: [],
          resultOpen: false,
        });
      }
    },

    startNewGame: async () => {
      const current = get();
      if (current.pending) return;
      if (!current.game) {
        await get().createGame();
        return;
      }

      set({ pending: true, actionError: null, notice: null });

      try {
        const next = await gameApi.createGame();
        set({
          game: next,
          status: 'ready',
          errorKind: null,
          initialError: null,
          pending: false,
          actionError: null,
          notice: null,
          selected: [],
          resultOpen: false,
        });
      } catch (error) {
        const apiError = toApiError(error);
        set({
          pending: false,
          actionError: { code: apiError.code, message: apiError.message },
        });
      }
    },

    syncGame: async () => {
      const { game, pending } = get();
      if (!game || pending) return;
      set({ actionError: null, notice: null });
      await refresh(false);
    },

    bid: async (score) => {
      const { game, pending } = get();
      if (
        !game ||
        pending ||
        game.phase !== 'bidding' ||
        game.currentPlayerId !== HUMAN_ID
      ) {
        return;
      }
      if (![0, 1, 2, 3].includes(score)) return;
      if (score > 0 && score <= game.bidding.currentBid) return;

      set({ pending: true, actionError: null, notice: null });

      try {
        const next = await gameApi.submitBid(game.id, score);
        const redealNotice =
          next.round > game.round ? `三家都不叫，已重新发牌（第 ${next.round} 轮）` : null;
        applySuccessfulGame(next, true);
        if (redealNotice) set({ notice: redealNotice });
      } catch (error) {
        await handleActionError(error);
      }
    },

    playSelected: async () => {
      const state = get();
      const { game, pending } = state;
      if (
        !game ||
        pending ||
        game.phase !== 'playing' ||
        game.currentPlayerId !== HUMAN_ID
      ) {
        return;
      }

      const human = game.players.find((player) => player.id === HUMAN_ID);
      const hand = human?.hand;
      if (!hand) return;

      const indices = [...new Set(state.selected)]
        .filter((index) => index >= 0 && index < hand.length)
        .sort((a, b) => a - b);
      if (indices.length === 0) return;

      const cards = indices.map((index) => hand[index]);
      set({ pending: true, actionError: null, notice: null });

      try {
        const next = await gameApi.submitPlay(game.id, cards);
        applySuccessfulGame(next, true);
      } catch (error) {
        await handleActionError(error);
      }
    },

    pass: async () => {
      const { game, pending } = get();
      if (
        !game ||
        pending ||
        game.phase !== 'playing' ||
        game.currentPlayerId !== HUMAN_ID ||
        game.lastPlay === null
      ) {
        return;
      }

      set({ pending: true, actionError: null, notice: null });

      try {
        const next = await gameApi.submitPass(game.id);
        applySuccessfulGame(next, true);
      } catch (error) {
        await handleActionError(error);
      }
    },

    toggleCard: (index) => {
      const { game, pending, status, selected } = get();
      if (status !== 'ready' || !game || pending) return;
      if (game.phase !== 'playing' || game.currentPlayerId !== HUMAN_ID) return;

      const human = game.players.find((player) => player.id === HUMAN_ID);
      if (!human?.hand || index < 0 || index >= human.hand.length) return;

      set({
        selected: selected.includes(index)
          ? selected.filter((item) => item !== index)
          : [...selected, index].sort((a, b) => a - b),
      });
    },

    clearSelection: () => set({ selected: [] }),
    dismissError: () => set({ actionError: null }),
    dismissNotice: () => set({ notice: null }),
    setResultOpen: (open) => set({ resultOpen: open }),
  };
});

export function resetGameStore(): void {
  useGameStore.setState({
    game: null,
    status: 'idle',
    errorKind: null,
    initialError: null,
    pending: false,
    actionError: null,
    notice: null,
    selected: [],
    resultOpen: false,
  });
}
