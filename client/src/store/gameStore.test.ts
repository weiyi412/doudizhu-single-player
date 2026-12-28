import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as gameApi from '../api';
import { ApiError } from '../api';
import type { GameState } from '../types';
import {
  createBiddingGame,
  createPlayingGame,
  makePattern,
  makePlayers,
} from '../test/fixtures';
import { resetGameStore, useGameStore } from './gameStore';

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();
  return {
    ...actual,
    createGame: vi.fn(),
    getGame: vi.fn(),
    submitBid: vi.fn(),
    submitPlay: vi.fn(),
    submitPass: vi.fn(),
  };
});

const createGameMock = vi.mocked(gameApi.createGame);
const getGameMock = vi.mocked(gameApi.getGame);
const submitBidMock = vi.mocked(gameApi.submitBid);
const submitPlayMock = vi.mocked(gameApi.submitPlay);
const submitPassMock = vi.mocked(gameApi.submitPass);

function seedStore(game: GameState, selected: number[] = []): void {
  useGameStore.setState({
    game,
    status: 'ready',
    errorKind: null,
    initialError: null,
    pending: false,
    actionError: null,
    notice: null,
    selected,
    resultOpen: false,
  });
}

beforeEach(() => {
  resetGameStore();
  vi.clearAllMocks();
});

describe('gameStore', () => {
  it('createGame 在加载中防重，StrictMode 下只发出一个创建请求', async () => {
    let resolveCreate: ((game: GameState) => void) | undefined;
    createGameMock.mockImplementation(
      () =>
        new Promise<GameState>((resolve) => {
          resolveCreate = resolve;
        }),
    );
    const game = createBiddingGame();

    const first = useGameStore.getState().createGame();
    const second = useGameStore.getState().createGame();

    expect(useGameStore.getState().status).toBe('loading');
    expect(createGameMock).toHaveBeenCalledTimes(1);

    resolveCreate?.(game);
    await Promise.all([first, second]);

    expect(useGameStore.getState().status).toBe('ready');
    expect(useGameStore.getState().game).toEqual(game);
  });

  it('初始创建失败展示阻塞错误，重试成功后进入牌桌', async () => {
    createGameMock.mockRejectedValueOnce(
      new ApiError('NETWORK_ERROR', '网络异常，请确认后端已启动（http://localhost:3000）'),
    );

    await useGameStore.getState().createGame();
    expect(useGameStore.getState().status).toBe('error');
    expect(useGameStore.getState().errorKind).toBe('create');
    expect(useGameStore.getState().initialError).toContain('http://localhost:3000');
    expect(useGameStore.getState().game).toBeNull();

    const game = createBiddingGame();
    createGameMock.mockResolvedValueOnce(game);
    await useGameStore.getState().createGame();
    expect(useGameStore.getState().status).toBe('ready');
    expect(useGameStore.getState().errorKind).toBeNull();
    expect(useGameStore.getState().initialError).toBeNull();
    expect(useGameStore.getState().game).toEqual(game);
  });

  it('重复点数按索引独立选中，出牌按索引升序提交并清空选中', async () => {
    const game = createPlayingGame({
      players: makePlayers(['3', '3', '4', '5'], 'player-0'),
    });
    seedStore(game);
    const next = createPlayingGame({
      id: game.id,
      players: makePlayers(['3', '5'], 'player-0'),
    });
    submitPlayMock.mockResolvedValue(next);

    useGameStore.getState().toggleCard(2);
    useGameStore.getState().toggleCard(0);
    expect(useGameStore.getState().selected).toEqual([0, 2]);

    await useGameStore.getState().playSelected();

    expect(submitPlayMock).toHaveBeenCalledWith(game.id, ['3', '4']);
    expect(useGameStore.getState().game).toEqual(next);
    expect(useGameStore.getState().selected).toEqual([]);
    expect(useGameStore.getState().pending).toBe(false);
  });

  it.each([
    ['INVALID_CARD_TYPE', '所选牌不构成合法牌型'],
    ['CANNOT_BEAT', '所选牌压不过上一手牌'],
  ])('%s 保留选中并展示错误，不触发 GET 同步', async (code, message) => {
    const game = createPlayingGame({
      players: makePlayers(['3', '3', '4', '5'], 'player-0'),
      lastPlay: {
        playerId: 'player-1',
        cards: ['4'],
        pattern: makePattern({ mainRank: '4' }),
      },
    });
    seedStore(game, [0, 2]);
    submitPlayMock.mockRejectedValue(new ApiError(code, message, 400));

    await useGameStore.getState().playSelected();

    expect(useGameStore.getState().selected).toEqual([0, 2]);
    expect(useGameStore.getState().actionError).toEqual({ code, message });
    expect(getGameMock).not.toHaveBeenCalled();
    expect(useGameStore.getState().pending).toBe(false);
  });

  it('WRONG_PHASE 展示错误后 GET 同步并清空过期选中', async () => {
    const game = createPlayingGame({
      players: makePlayers(['3', '3', '4'], 'player-0'),
    });
    seedStore(game, [0]);
    submitPlayMock.mockRejectedValue(new ApiError('WRONG_PHASE', '当前阶段不能出牌', 409));
    const synced = createPlayingGame({
      id: game.id,
      players: makePlayers(['4', '5', '6', '7'], 'player-0'),
    });
    getGameMock.mockResolvedValue(synced);

    await useGameStore.getState().playSelected();

    expect(getGameMock).toHaveBeenCalledWith(game.id);
    expect(useGameStore.getState().game).toEqual(synced);
    expect(useGameStore.getState().selected).toEqual([]);
    expect(useGameStore.getState().actionError).toEqual({
      code: 'WRONG_PHASE',
      message: '当前阶段不能出牌',
    });
  });

  it('GAME_NOT_FOUND 进入阻塞错误态', async () => {
    const game = createPlayingGame();
    seedStore(game, [0]);
    submitPlayMock.mockRejectedValue(new ApiError('GAME_NOT_FOUND', '对局不存在或已失效', 404));

    await useGameStore.getState().playSelected();

    const state = useGameStore.getState();
    expect(state.game).toBeNull();
    expect(state.status).toBe('error');
    expect(state.errorKind).toBe('expired');
    expect(state.initialError).toBe('对局不存在或已失效');
    expect(state.selected).toEqual([]);
    expect(state.resultOpen).toBe(false);
  });

  it('叫分后重新发牌时产生轮次提示', async () => {
    const game = createBiddingGame();
    seedStore(game);
    const redealt = createBiddingGame({
      id: game.id,
      round: 2,
      events: [{ seq: 1, type: 'redeal' }],
    });
    submitBidMock.mockResolvedValue(redealt);

    await useGameStore.getState().bid(0);

    expect(submitBidMock).toHaveBeenCalledWith(game.id, 0);
    expect(useGameStore.getState().game).toEqual(redealt);
    expect(useGameStore.getState().notice).toContain('重新发牌');
    expect(useGameStore.getState().pending).toBe(false);
  });

  it('首出时 pass 被本地守卫拦截', async () => {
    const game = createPlayingGame({ lastPlay: null });
    seedStore(game);

    await useGameStore.getState().pass();

    expect(submitPassMock).not.toHaveBeenCalled();
  });

  it('再来一局失败时保留终局和结果弹层并提示错误', async () => {
    const finished = createPlayingGame({
      phase: 'finished',
      winner: { side: 'landlord', playerId: 'player-0' },
    });
    seedStore(finished);
    useGameStore.setState({ resultOpen: true });
    createGameMock.mockRejectedValue(
      new ApiError('NETWORK_ERROR', '网络异常，请确认后端已启动（http://localhost:3000）'),
    );

    await useGameStore.getState().startNewGame();

    const state = useGameStore.getState();
    expect(state.game).toEqual(finished);
    expect(state.status).toBe('ready');
    expect(state.resultOpen).toBe(true);
    expect(state.actionError?.code).toBe('NETWORK_ERROR');
    expect(state.pending).toBe(false);
  });

  it('终局响应自动打开结果弹层', async () => {
    const game = createPlayingGame({
      players: makePlayers(['3', '3', '4', '5'], 'player-0'),
      lastPlay: {
        playerId: 'player-1',
        cards: ['4'],
        pattern: makePattern({ mainRank: '4' }),
      },
      currentPlayerId: 'player-0',
    });
    seedStore(game);
    const finished = {
      ...game,
      phase: 'finished' as const,
      winner: { side: 'landlord' as const, playerId: 'player-0' },
    };
    submitPassMock.mockResolvedValue(finished);

    await useGameStore.getState().pass();

    expect(useGameStore.getState().resultOpen).toBe(true);
    expect(useGameStore.getState().game?.phase).toBe('finished');
  });
});
