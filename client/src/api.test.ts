import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_BASE_URL,
  createGame,
  submitBid,
  submitPass,
  submitPlay,
} from './api';
import { createBiddingGame } from './test/fixtures';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

describe('API 客户端', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('创建对局调用 POST /games 并返回 game', async () => {
    const game = createBiddingGame();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, game }, 201));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createGame()).resolves.toEqual(game);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/games`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('按契约发送叫分、出牌与 Pass 请求', async () => {
    const game = createBiddingGame();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, game }));
    vi.stubGlobal('fetch', fetchMock);

    await submitBid('g/1', 2);
    await submitPlay('g/1', ['3', '3']);
    await submitPass('g/1');

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${API_BASE_URL}/games/g%2F1/bid`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ score: 2 }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${API_BASE_URL}/games/g%2F1/play`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ cards: ['3', '3'] }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      `${API_BASE_URL}/games/g%2F1/pass`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('非 2xx 业务错误解析为带 code 与后端原文的 ApiError', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ ok: false, error: '所选牌压不过上一手牌', code: 'CANNOT_BEAT' }, 400),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(submitPlay('game-1', ['3'])).rejects.toMatchObject({
      name: 'ApiError',
      code: 'CANNOT_BEAT',
      message: '所选牌压不过上一手牌',
      status: 400,
    });
  });

  it('网络异常归一为 NETWORK_ERROR 并提示后端地址', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createGame()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'NETWORK_ERROR',
      message: expect.stringContaining('http://localhost:3000'),
    });
  });

  it('200 响应但内容非法时返回 INVALID_RESPONSE', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'not-json',
    } as Response);
    vi.stubGlobal('fetch', fetchMock);

    await expect(createGame()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
      status: 200,
    });
  });
});
