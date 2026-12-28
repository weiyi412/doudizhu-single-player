import type { ApiErrorBody, ApiSuccess, BidScore, GameState } from './types';

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();

export const API_BASE_URL = (configuredBase || 'http://localhost:3000/api').replace(/\/+$/, '');

function resolveServiceOrigin(): string {
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export const NETWORK_ERROR_MESSAGE = `网络异常，请确认后端已启动（${resolveServiceOrigin()}）`;

export class ApiError extends Error {
  readonly code: string;
  readonly status: number | null;

  constructor(code: string, message: string, status: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof Error && error.message) {
    return new ApiError('UNKNOWN_ERROR', error.message);
  }
  return new ApiError('UNKNOWN_ERROR', '请求失败，请稍后重试');
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return record.ok === false && typeof record.error === 'string' && typeof record.code === 'string';
}

function isApiSuccess(value: unknown): value is ApiSuccess {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return record.ok === true && Boolean(record.game) && typeof record.game === 'object';
}

async function request(path: string, init?: RequestInit): Promise<GameState> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
  }

  let text = '';
  try {
    text = await response.text();
  } catch {
    throw new ApiError('INVALID_RESPONSE', '无法读取服务端响应', response.status);
  }

  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new ApiError('INVALID_RESPONSE', '服务端返回了无法解析的数据', response.status);
    }
  }

  if (response.ok && isApiSuccess(body)) {
    return body.game;
  }

  if (isApiErrorBody(body)) {
    throw new ApiError(body.code, body.error, response.status);
  }

  if (!response.ok) {
    throw new ApiError(`HTTP_${response.status}`, `请求失败（HTTP ${response.status}）`, response.status);
  }

  throw new ApiError('INVALID_RESPONSE', '服务端返回了无法解析的数据', response.status);
}

function postJson(path: string, payload: unknown): Promise<GameState> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function createGame(): Promise<GameState> {
  return request('/games', { method: 'POST' });
}

export function getGame(gameId: string): Promise<GameState> {
  return request(`/games/${encodeURIComponent(gameId)}`, { method: 'GET' });
}

export function submitBid(gameId: string, score: BidScore): Promise<GameState> {
  return postJson(`/games/${encodeURIComponent(gameId)}/bid`, { score });
}

export function submitPlay(gameId: string, cards: string[]): Promise<GameState> {
  return postJson(`/games/${encodeURIComponent(gameId)}/play`, { cards });
}

export function submitPass(gameId: string): Promise<GameState> {
  return request(`/games/${encodeURIComponent(gameId)}/pass`, { method: 'POST' });
}
