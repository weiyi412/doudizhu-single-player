import { StrictMode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { API_BASE_URL } from './api';
import { resetGameStore } from './store/gameStore';
import {
  createBiddingGame,
  createPlayingGame,
  makePattern,
  makePlayers,
} from './test/fixtures';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

const PLAYING_HAND = [
  '3',
  '3',
  '4',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
  '2',
  '小王',
  '大王',
];

const singleFour = makePattern({ mainRank: '4' });

const biddingGame = createBiddingGame({ id: 'game-1' });
const nextBiddingGame = createBiddingGame({
  id: 'game-2',
  players: makePlayers(['3', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王', '4']),
});
const playingGame = createPlayingGame({
  id: 'game-1',
  landlordId: 'player-1',
  players: makePlayers(PLAYING_HAND, 'player-1'),
  bottomCards: ['7', '8', '9'],
  currentPlayerId: 'player-0',
  bidding: {
    currentBid: 2,
    highestBidderId: 'player-1',
    bids: [
      { playerId: 'player-0', score: 0 },
      { playerId: 'player-1', score: 2 },
      { playerId: 'player-2', score: 0 },
    ],
  },
  lastPlay: {
    playerId: 'player-1',
    cards: ['4'],
    pattern: singleFour,
  },
  passCount: 0,
  events: [
    { seq: 1, type: 'bid', playerId: 'player-0', score: 0 },
    { seq: 2, type: 'bid', playerId: 'player-1', score: 2 },
    { seq: 3, type: 'bid', playerId: 'player-2', score: 0 },
    { seq: 4, type: 'play', playerId: 'player-1', cards: ['4'], pattern: singleFour },
  ],
});
const finishedGame = {
  ...playingGame,
  phase: 'finished' as const,
  winner: { side: 'peasants' as const, playerId: 'player-2' },
  events: [
    ...playingGame.events,
    { seq: 5, type: 'pass' as const, playerId: 'player-0' },
    { seq: 6, type: 'finish' as const, playerId: 'player-2', winnerSide: 'peasants' as const },
  ],
};

beforeEach(() => {
  resetGameStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('App 端到端交互', () => {
  it('完成创建、叫分、选牌错误提示、Pass、结果弹层与再来一局', async () => {
    const user = userEvent.setup();
    let createCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (method === 'POST' && url === `${API_BASE_URL}/games`) {
        createCalls += 1;
        return jsonResponse(
          { ok: true, game: createCalls === 1 ? biddingGame : nextBiddingGame },
          201,
        );
      }

      if (method === 'POST' && url === `${API_BASE_URL}/games/game-1/bid`) {
        expect(JSON.parse(String(init?.body))).toEqual({ score: 0 });
        return jsonResponse({ ok: true, game: playingGame });
      }

      if (method === 'POST' && url === `${API_BASE_URL}/games/game-1/play`) {
        expect(JSON.parse(String(init?.body))).toEqual({ cards: ['3'] });
        return jsonResponse(
          { ok: false, error: '所选牌压不过上一手牌', code: 'CANNOT_BEAT' },
          400,
        );
      }

      if (method === 'POST' && url === `${API_BASE_URL}/games/game-1/pass`) {
        return jsonResponse({ ok: true, game: finishedGame });
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    expect(screen.getByText('正在洗牌…')).toBeInTheDocument();
    expect(await screen.findByText('轮到你叫分')).toBeInTheDocument();
    expect(createCalls).toBe(1);
    expect(screen.getAllByLabelText('牌背')).toHaveLength(3);
    expect(screen.getByText('叫分后揭晓')).toBeInTheDocument();
    expect(screen.getByText('目前无人叫分')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '不叫' }));
    expect(await screen.findByText('轮到你出牌')).toBeInTheDocument();
    expect(screen.getByText('最近一手')).toBeInTheDocument();
    expect(screen.getByText('单张')).toBeInTheDocument();

    const firstThree = screen.getByRole('button', { name: '3 第 1 张' });
    const secondThree = screen.getByRole('button', { name: '3 第 2 张' });
    await user.click(firstThree);
    expect(firstThree).toHaveAttribute('aria-pressed', 'true');
    expect(secondThree).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: '出牌（已选 1 张）' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('所选牌压不过上一手牌');
    expect(alert).toHaveTextContent('CANNOT_BEAT');
    expect(firstThree).toHaveAttribute('aria-pressed', 'true');

    await user.click(firstThree);
    expect(screen.queryByText('已选 1 张')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '不出' }));
    const dialog = await screen.findByRole('dialog', { name: '对局结束' });
    expect(within(dialog).getByText('胜利')).toBeInTheDocument();
    expect(within(dialog).getByText('农民获胜')).toBeInTheDocument();
    expect(within(dialog).getAllByText('电脑B').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('你的身份')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: '查看牌桌' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: '再来一局' }));
    expect(await screen.findByText('轮到你叫分')).toBeInTheDocument();
    await waitFor(() => expect(createCalls).toBe(2));
    expect(screen.getByText('叫分后揭晓')).toBeInTheDocument();
  });

  it('进行中点击新开一局需要二次确认，取消不重开', async () => {
    const user = userEvent.setup();
    let createCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'POST' && url === `${API_BASE_URL}/games`) {
        createCalls += 1;
        return jsonResponse(
          { ok: true, game: createCalls === 1 ? biddingGame : nextBiddingGame },
          201,
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    expect(await screen.findByText('轮到你叫分')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '新开一局' }));
    const dialog = await screen.findByRole('dialog', { name: '新开一局' });
    expect(
      within(dialog).getByText('当前对局进度将丢失，确定重新开始？'),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(createCalls).toBe(1);

    await user.click(screen.getByRole('button', { name: '新开一局' }));
    const confirmDialog = await screen.findByRole('dialog', { name: '新开一局' });
    await user.click(within(confirmDialog).getByRole('button', { name: '新开一局' }));
    await waitFor(() => expect(createCalls).toBe(2));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('轮到你叫分')).toBeInTheDocument();
  });
});
