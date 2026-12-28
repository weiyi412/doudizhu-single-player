import express from 'express';
import {
  GameError,
  HUMAN_ID,
  advanceAi,
  applyBid,
  applyPass,
  applyPlay,
  createGame,
  gameError,
  toPublicState,
} from './game.js';
import { gameStore } from './store.js';

const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

function corsMiddleware(req, res, next) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(corsMiddleware);
  app.use(express.json({ limit: '100kb' }));

  const requireGame = (req) => {
    const game = gameStore.get(req.params.id);
    if (!game) throw gameError('GAME_NOT_FOUND', '对局不存在或已失效');
    return game;
  };

  const requireObjectBody = (req) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      throw gameError('INVALID_REQUEST', '请求体必须为 JSON 对象');
    }
    return req.body;
  };

  app.post('/api/games', (req, res) => {
    const game = createGame();
    gameStore.set(game.id, game);
    res.status(201).json({ ok: true, game: toPublicState(game) });
  });

  app.get('/api/games/:id', (req, res) => {
    const game = requireGame(req);
    res.json({ ok: true, game: toPublicState(game) });
  });

  app.post('/api/games/:id/bid', (req, res) => {
    const game = requireGame(req);
    const body = requireObjectBody(req);
    if (body.score === undefined) {
      throw gameError('INVALID_REQUEST', '请求体必须包含 score 字段');
    }
    applyBid(game, HUMAN_ID, body.score);
    advanceAi(game);
    res.json({ ok: true, game: toPublicState(game) });
  });

  app.post('/api/games/:id/play', (req, res) => {
    const game = requireGame(req);
    const body = requireObjectBody(req);
    if (!Array.isArray(body.cards)) {
      throw gameError('INVALID_REQUEST', '请求体必须包含 cards 数组');
    }
    if (body.cards.some((card) => typeof card !== 'string')) {
      throw gameError('INVALID_REQUEST', 'cards 必须为字符串数组');
    }
    applyPlay(game, HUMAN_ID, body.cards);
    advanceAi(game);
    res.json({ ok: true, game: toPublicState(game) });
  });

  app.post('/api/games/:id/pass', (req, res) => {
    const game = requireGame(req);
    applyPass(game, HUMAN_ID);
    advanceAi(game);
    res.json({ ok: true, game: toPublicState(game) });
  });

  app.use((req, res) => {
    res.status(404).json({ ok: false, error: '接口不存在', code: 'NOT_FOUND' });
  });

  app.use((err, req, res, next) => {
    if (err instanceof GameError) {
      res.status(err.status).json({ ok: false, error: err.message, code: err.code });
      return;
    }
    if (err && err.type === 'entity.parse.failed') {
      res.status(400).json({ ok: false, error: '请求体不是合法的 JSON', code: 'INVALID_REQUEST' });
      return;
    }
    if (err && err.type === 'entity.too.large') {
      res.status(413).json({ ok: false, error: '请求体过大', code: 'INVALID_REQUEST' });
      return;
    }
    res.status(500).json({ ok: false, error: '服务器内部错误', code: 'INTERNAL_ERROR' });
  });

  return app;
}
