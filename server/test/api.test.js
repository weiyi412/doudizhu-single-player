import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { gameStore } from '../src/store.js';
import { createGame, toPublicState } from '../src/game.js';
import { chooseAiBid, chooseAiMove } from '../src/ai.js';
import { analyzePattern, canBeat, findAllPatterns } from '../src/patterns.js';
import { RANK_VALUE, sortCards } from '../src/cards.js';

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  gameStore.clear();
});

async function request(method, path, body, headers = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: text ? JSON.parse(text) : null,
  };
}

function nextPlayerId(playerId) {
  const ids = ['player-0', 'player-1', 'player-2'];
  return ids[(ids.indexOf(playerId) + 1) % ids.length];
}

function makePlayingGame({
  human = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'],
  player1 = ['3', '3', '3'],
  player2 = ['4', '4', '4'],
  landlordId = 'player-0',
  currentPlayerId = 'player-0',
  lastPlay = null,
  passCount = 0,
  id = 'fixed-game',
} = {}) {
  const game = createGame({ seed: 99, id });
  game.phase = 'playing';
  game.landlordId = landlordId;
  game.players[0].hand = sortCards(human);
  game.players[1].hand = sortCards(player1);
  game.players[2].hand = sortCards(player2);
  game.players.forEach((player) => {
    player.isLandlord = player.id === landlordId;
  });
  game.currentPlayerId = currentPlayerId;
  game.lastPlay = lastPlay;
  game.passCount = passCount;
  game.bidding = { currentBid: 1, highestBidderId: landlordId, bids: [] };
  gameStore.set(game.id, game);
  return game;
}

function assertEventLog(events) {
  let expectedTurn = 'player-0';
  let currentBid = 0;
  let bidsInRound = 0;
  let highestBidder = null;
  let bidding = events[0].type === 'bid' || events[0].type === 'redeal';
  let lastPlayEvent = null;
  let passCount = 0;
  let landlordId = null;

  events.forEach((event, index) => {
    assert.equal(event.seq, index + 1);
    if (event.type === 'bid') {
      assert.equal(bidding, true);
      assert.equal(event.playerId, expectedTurn);
      assert.ok(event.score === 0 || event.score > currentBid);
      if (event.score > 0) {
        currentBid = event.score;
        highestBidder = event.playerId;
      }
      bidsInRound += 1;
      if (event.score === 3 || bidsInRound === 3) {
        assert.ok(highestBidder);
        landlordId = highestBidder;
        expectedTurn = highestBidder;
        bidding = false;
      } else {
        expectedTurn = nextPlayerId(event.playerId);
      }
    } else if (event.type === 'redeal') {
      assert.equal(bidding, true);
      assert.equal(currentBid, 0);
      assert.equal(bidsInRound, 3);
      expectedTurn = 'player-0';
      currentBid = 0;
      bidsInRound = 0;
      highestBidder = null;
      lastPlayEvent = null;
      passCount = 0;
    } else if (event.type === 'play') {
      assert.equal(bidding, false);
      assert.equal(event.playerId, expectedTurn);
      assert.ok(
        findAllPatterns(event.cards).some(
          (pattern) => JSON.stringify(pattern) === JSON.stringify(event.pattern),
        ),
      );
      if (lastPlayEvent !== null) {
        assert.equal(canBeat(event.pattern, lastPlayEvent.pattern), true);
      }
      lastPlayEvent = event;
      passCount = 0;
      expectedTurn = nextPlayerId(event.playerId);
    } else if (event.type === 'pass') {
      assert.equal(bidding, false);
      assert.equal(event.playerId, expectedTurn);
      assert.ok(lastPlayEvent !== null);
      passCount += 1;
      if (passCount >= 2) {
        expectedTurn = lastPlayEvent.playerId;
        lastPlayEvent = null;
        passCount = 0;
      } else {
        expectedTurn = nextPlayerId(event.playerId);
      }
    } else if (event.type === 'finish') {
      assert.equal(nextPlayerId(event.playerId), expectedTurn);
      assert.equal(event.winnerSide, event.playerId === landlordId ? 'landlord' : 'peasants');
    }
  });
  return { landlordId };
}

test('POST /api/games 创建对局返回 201 与完整 GameState', async () => {
  const response = await request('POST', '/api/games');
  assert.equal(response.status, 201);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.json.ok, true);
  const { game } = response.json;
  assert.equal(typeof game.id, 'string');
  assert.equal(game.phase, 'bidding');
  assert.equal(game.round, 1);
  assert.equal(game.humanPlayerId, 'player-0');
  assert.equal(game.landlordId, null);
  assert.equal(game.currentPlayerId, 'player-0');
  assert.deepEqual(game.bottomCards, []);
  assert.deepEqual(game.bidding, { currentBid: 0, highestBidderId: null, bids: [] });
  assert.equal(game.lastPlay, null);
  assert.equal(game.passCount, 0);
  assert.equal(game.winner, null);
  assert.deepEqual(game.events, []);

  assert.equal(game.players.length, 3);
  assert.deepEqual(game.players.map((player) => player.id), ['player-0', 'player-1', 'player-2']);
  assert.deepEqual(game.players.map((player) => player.name), ['你', '电脑A', '电脑B']);
  assert.deepEqual(game.players.map((player) => player.isHuman), [true, false, false]);
  assert.deepEqual(game.players.map((player) => player.isLandlord), [false, false, false]);
  assert.deepEqual(game.players.map((player) => player.handCount), [17, 17, 17]);
  assert.equal(game.players[0].hand.length, 17);
  assert.deepEqual(game.players[0].hand, sortCards(game.players[0].hand));
  assert.equal(Object.hasOwn(game.players[1], 'hand'), false);
  assert.equal(Object.hasOwn(game.players[2], 'hand'), false);
});

test('GET /api/games/:id 查询状态，未知对局返回 404 GAME_NOT_FOUND', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;
  const fetched = await request('GET', `/api/games/${gameId}`);
  assert.equal(fetched.status, 200);
  assert.deepEqual(fetched.json, created.json);

  const missing = await request('GET', '/api/games/not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.json.ok, false);
  assert.equal(missing.json.code, 'GAME_NOT_FOUND');
  assert.equal(typeof missing.json.error, 'string');
  assert.ok(missing.json.error.length > 0);

  for (const [method, path, body] of [
    ['POST', '/api/games/not-exist/bid', { score: 1 }],
    ['POST', '/api/games/not-exist/play', { cards: ['3'] }],
    ['POST', '/api/games/not-exist/pass', undefined],
  ]) {
    const response = await request(method, path, body);
    assert.equal(response.status, 404);
    assert.equal(response.json.code, 'GAME_NOT_FOUND');
  }
});

test('CORS 允许 http://localhost:5173 并响应预检请求', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;

  const preflight = await request('OPTIONS', '/api/games', undefined, {
    Origin: 'http://localhost:5173',
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'Content-Type',
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.match(preflight.headers.get('access-control-allow-methods'), /POST/);
  assert.match(preflight.headers.get('access-control-allow-headers'), /Content-Type/i);

  const getWithOrigin = await request('GET', `/api/games/${gameId}`, undefined, {
    Origin: 'http://localhost:5173',
  });
  assert.equal(getWithOrigin.status, 200);
  assert.equal(getWithOrigin.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const disallowed = await request('GET', `/api/games/${gameId}`, undefined, {
    Origin: 'http://evil.example',
  });
  assert.equal(disallowed.status, 200);
  assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
});

test('POST /bid：叫 3 分立即成为地主，拍平状态为 playing 且人类获得底牌', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;
  const response = await request('POST', `/api/games/${gameId}/bid`, { score: 3 });
  assert.equal(response.status, 200);
  assert.equal(response.json.ok, true);
  const { game } = response.json;
  assert.equal(game.phase, 'playing');
  assert.equal(game.landlordId, 'player-0');
  assert.equal(game.currentPlayerId, 'player-0');
  assert.equal(game.players[0].isLandlord, true);
  assert.equal(game.players[0].handCount, 20);
  assert.equal(game.players[0].hand.length, 20);
  assert.equal(game.players[1].handCount, 17);
  assert.equal(game.players[2].handCount, 17);
  assert.equal(game.bottomCards.length, 3);
  assert.equal(game.bidding.currentBid, 3);
  assert.equal(game.bidding.highestBidderId, 'player-0');
  assert.deepEqual(game.events, [
    { seq: 1, type: 'bid', playerId: 'player-0', score: 3 },
  ]);

  const secondBid = await request('POST', `/api/games/${gameId}/bid`, { score: 1 });
  assert.equal(secondBid.status, 409);
  assert.equal(secondBid.json.ok, false);
  assert.equal(secondBid.json.code, 'WRONG_PHASE');
  assert.equal(typeof secondBid.json.error, 'string');
});

test('POST /bid：0 分后 AI 同步叫分，返回稳定状态且事件合法', async () => {
  for (let round = 0; round < 5; round += 1) {
    const created = await request('POST', '/api/games');
    const gameId = created.json.game.id;
    const response = await request('POST', `/api/games/${gameId}/bid`, { score: 0 });
    assert.equal(response.status, 200);
    const { game } = response.json;
    assert.ok(game.phase === 'finished' || game.currentPlayerId === 'player-0');
    if (game.phase === 'bidding') {
      assert.equal(game.round, 2);
      assert.deepEqual(game.bottomCards, []);
      assert.equal(game.landlordId, null);
      assert.equal(game.events[game.events.length - 1].type, 'redeal');
    } else {
      assert.ok(game.landlordId);
      assert.equal(game.bottomCards.length, 3);
      assert.equal(game.players.find((p) => p.id === game.landlordId).isLandlord, true);
      assert.ok(game.players.find((p) => p.id === game.landlordId).handCount <= 20);
    }
    assertEventLog(game.events);
  }
});

test('POST /bid：INVALID_REQUEST / INVALID_BID 错误码与错误体格式', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;

  const emptyBody = await request('POST', `/api/games/${gameId}/bid`, {});
  assert.equal(emptyBody.status, 400);
  assert.deepEqual(Object.keys(emptyBody.json).sort(), ['code', 'error', 'ok']);
  assert.equal(emptyBody.json.ok, false);
  assert.equal(emptyBody.json.code, 'INVALID_REQUEST');

  const malformed = await request('POST', `/api/games/${gameId}/bid`, '{bad json');
  assert.equal(malformed.status, 400);
  assert.equal(malformed.json.code, 'INVALID_REQUEST');

  for (const score of [4, -1, 1.5, '2', null]) {
    const response = await request('POST', `/api/games/${gameId}/bid`, { score });
    assert.equal(response.status, 400, `score=${JSON.stringify(score)}`);
    assert.equal(response.json.ok, false);
    assert.equal(response.json.code, 'INVALID_BID');
    assert.equal(typeof response.json.error, 'string');
  }

  const game2 = createGame({ seed: 11, id: 'bid-check' });
  game2.bidding.currentBid = 2;
  game2.bidding.highestBidderId = 'player-1';
  game2.bidding.bids = [{ playerId: 'player-1', score: 2 }];
  gameStore.set(game2.id, game2);

  const tooLow = await request('POST', `/api/games/${game2.id}/bid`, { score: 2 });
  assert.equal(tooLow.status, 400);
  assert.equal(tooLow.json.code, 'INVALID_BID');
  const lower = await request('POST', `/api/games/${game2.id}/bid`, { score: 1 });
  assert.equal(lower.status, 400);
  assert.equal(lower.json.code, 'INVALID_BID');
  const higher = await request('POST', `/api/games/${game2.id}/bid`, { score: 3 });
  assert.equal(higher.status, 200);
  assert.equal(higher.json.game.phase, 'playing');
  assert.equal(higher.json.game.landlordId, 'player-0');
});

test('POST /play 与 /pass 在叫分阶段返回 409 WRONG_PHASE', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;
  const play = await request('POST', `/api/games/${gameId}/play`, { cards: ['3'] });
  assert.equal(play.status, 409);
  assert.equal(play.json.code, 'WRONG_PHASE');
  const pass = await request('POST', `/api/games/${gameId}/pass`);
  assert.equal(pass.status, 409);
  assert.equal(pass.json.code, 'WRONG_PHASE');
});

test('POST /play：首出单张成功并同步 AI，返回稳定状态', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;
  const bid = await request('POST', `/api/games/${gameId}/bid`, { score: 3 });
  const handBefore = bid.json.game.players[0].hand;
  const lowest = handBefore[0];
  const response = await request('POST', `/api/games/${gameId}/play`, { cards: [lowest] });
  assert.equal(response.status, 200);
  assert.equal(response.json.ok, true);
  const { game } = response.json;
  assert.ok(game.phase === 'finished' || game.currentPlayerId === 'player-0');
  assert.equal(game.players[0].handCount, 19);
  assert.equal(game.players[0].hand.length, 19);
  assert.deepEqual(game.players[0].hand, sortCards(game.players[0].hand));
  assert.deepEqual(game.events[1], {
    seq: 2,
    type: 'play',
    playerId: 'player-0',
    cards: [lowest],
    pattern: analyzePattern([lowest]),
  });
  assert.ok(game.events.length >= 3, '人类出牌后 AI 应当同步行动');
  assertEventLog(game.events);
});

test('POST /play：INVALID_REQUEST / INVALID_CARDS / INVALID_CARD_TYPE', async () => {
  const created = await request('POST', '/api/games');
  const gameId = created.json.game.id;
  const bid = await request('POST', `/api/games/${gameId}/bid`, { score: 3 });
  const humanHand = bid.json.game.players[0].hand;

  for (const [body, expectedStatus, expectedCode] of [
    [{}, 400, 'INVALID_REQUEST'],
    [{ cards: '3' }, 400, 'INVALID_REQUEST'],
    [{ cards: [3] }, 400, 'INVALID_REQUEST'],
    [{ cards: [] }, 400, 'INVALID_CARDS'],
    [{ cards: ['不存在的牌'] }, 400, 'INVALID_CARDS'],
  ]) {
    const response = await request('POST', `/api/games/${gameId}/play`, body);
    assert.equal(response.status, expectedStatus, JSON.stringify(body));
    assert.equal(response.json.ok, false);
    assert.equal(response.json.code, expectedCode, JSON.stringify(body));
  }

  const rareRank = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王']
    .map((rank) => ({ rank, count: humanHand.filter((card) => card === rank).length }))
    .sort((a, b) => a.count - b.count)[0];
  const tooManyCopies = Array.from({ length: rareRank.count + 1 }, () => rareRank.rank);
  const tooManyResponse = await request('POST', `/api/games/${gameId}/play`, { cards: tooManyCopies });
  assert.equal(tooManyResponse.status, 400);
  assert.equal(tooManyResponse.json.code, 'INVALID_CARDS');

  makePlayingGame({
    id: 'invalid-type',
    human: ['3', '4', '5', '6', '7', '8', '9'],
    currentPlayerId: 'player-0',
  });
  const invalidType = await request('POST', '/api/games/invalid-type/play', { cards: ['3', '4'] });
  assert.equal(invalidType.status, 400);
  assert.equal(invalidType.json.code, 'INVALID_CARD_TYPE');
});

test('POST /play：CANNOT_BEAT 与炸弹、火箭特例', async () => {
  makePlayingGame({
    id: 'beat-check',
    human: ['3', 'A'],
    currentPlayerId: 'player-0',
    lastPlay: { playerId: 'player-1', cards: ['K'], pattern: analyzePattern(['K']) },
  });
  const cannotBeat = await request('POST', '/api/games/beat-check/play', { cards: ['3'] });
  assert.equal(cannotBeat.status, 400);
  assert.equal(cannotBeat.json.code, 'CANNOT_BEAT');

  const acePlays = await request('POST', '/api/games/beat-check/play', { cards: ['A'] });
  assert.equal(acePlays.status, 200);
  assert.equal(acePlays.json.game.phase, 'playing');
  assert.equal(acePlays.json.game.lastPlay, null);
  assert.equal(acePlays.json.game.currentPlayerId, 'player-0');
  assert.deepEqual(acePlays.json.game.events.map((event) => event.type), ['play', 'pass', 'pass']);
  assert.deepEqual(acePlays.json.game.players[0].hand, ['3']);

  makePlayingGame({
    id: 'bomb-check',
    human: ['9', '9', '9', '9', '3'],
    player1: ['4', '4'],
    player2: ['5', '5'],
    currentPlayerId: 'player-0',
    lastPlay: {
      playerId: 'player-1',
      cards: ['3', '4', '5', '6', '7'],
      pattern: analyzePattern(['3', '4', '5', '6', '7']),
    },
  });
  const bombPlays = await request('POST', '/api/games/bomb-check/play', {
    cards: ['9', '9', '9', '9'],
  });
  assert.equal(bombPlays.status, 200);
  assert.equal(bombPlays.json.game.events[0].pattern.type, 'BOMB');
  assert.equal(bombPlays.json.game.lastPlay, null);
  assert.equal(bombPlays.json.game.currentPlayerId, 'player-0');
  assert.deepEqual(
    bombPlays.json.game.events.map((event) => [event.type, event.playerId]),
    [['play', 'player-0'], ['pass', 'player-1'], ['pass', 'player-2']],
  );

  makePlayingGame({
    id: 'rocket-check',
    human: ['小王', '大王', '3'],
    player1: ['4', '4'],
    player2: ['5', '5'],
    currentPlayerId: 'player-0',
    lastPlay: {
      playerId: 'player-1',
      cards: ['9', '9', '9', '9'],
      pattern: analyzePattern(['9', '9', '9', '9']),
    },
  });
  const rocketPlays = await request('POST', '/api/games/rocket-check/play', {
    cards: ['小王', '大王'],
  });
  assert.equal(rocketPlays.status, 200);
  assert.equal(rocketPlays.json.game.events[0].pattern.type, 'ROCKET');
  assert.deepEqual(
    rocketPlays.json.game.events.map((event) => [event.type, event.playerId]),
    [['play', 'player-0'], ['pass', 'player-1'], ['pass', 'player-2']],
  );

  makePlayingGame({
    id: 'rocket-block',
    human: ['9', '9', '9', '9'],
    currentPlayerId: 'player-0',
    lastPlay: {
      playerId: 'player-1',
      cards: ['小王', '大王'],
      pattern: analyzePattern(['小王', '大王']),
    },
  });
  const blocked = await request('POST', '/api/games/rocket-block/play', {
    cards: ['9', '9', '9', '9'],
  });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.json.code, 'CANNOT_BEAT');

  makePlayingGame({
    id: 'four-two-block',
    human: ['6', '6', '6', '6', '8', '9'],
    currentPlayerId: 'player-0',
    lastPlay: {
      playerId: 'player-1',
      cards: ['3', '3', '3', '3'],
      pattern: analyzePattern(['3', '3', '3', '3']),
    },
  });
  const fourTwo = await request('POST', '/api/games/four-two-block/play', {
    cards: ['6', '6', '6', '6', '8', '9'],
  });
  assert.equal(fourTwo.status, 400);
  assert.equal(fourTwo.json.code, 'CANNOT_BEAT');
});

test('POST /pass：首出不能 Pass；跟牌 Pass 成功并同步 AI 合法行动', async () => {
  makePlayingGame({
    id: 'pass-leading',
    human: ['6', '6'],
    currentPlayerId: 'player-0',
    lastPlay: null,
  });
  const leading = await request('POST', '/api/games/pass-leading/pass');
  assert.equal(leading.status, 400);
  assert.equal(leading.json.code, 'CANNOT_PASS_WHEN_LEADING');

  makePlayingGame({
    id: 'pass-following',
    human: ['6', '6'],
    player1: ['4', '4'],
    player2: ['5', '5'],
    currentPlayerId: 'player-0',
    lastPlay: { playerId: 'player-2', cards: ['3'], pattern: analyzePattern(['3']) },
  });
  const following = await request('POST', '/api/games/pass-following/pass');
  assert.equal(following.status, 200);
  const { game } = following.json;
  assert.equal(game.events[0].type, 'pass');
  assert.equal(game.events[0].playerId, 'player-0');
  assert.equal(game.lastPlay.playerId, 'player-2');
  assert.deepEqual(game.lastPlay.cards, ['5']);
  assert.equal(game.currentPlayerId, 'player-0');
  assert.equal(game.passCount, 0);
  assert.deepEqual(
    game.events.map((event) => [event.type, event.playerId]),
    [['pass', 'player-0'], ['play', 'player-1'], ['play', 'player-2']],
  );
  assert.deepEqual(game.events[1].cards, ['4']);
  assert.deepEqual(game.events[2].cards, ['5']);
});

test('NOT_YOUR_TURN 与 WRONG_PHASE 由服务端状态机强制校验', async () => {
  const biddingGame = createGame({ seed: 21, id: 'not-turn-bid' });
  biddingGame.currentPlayerId = 'player-1';
  gameStore.set(biddingGame.id, biddingGame);
  const biddingWrongTurn = await request('POST', '/api/games/not-turn-bid/bid', { score: 1 });
  assert.equal(biddingWrongTurn.status, 409);
  assert.equal(biddingWrongTurn.json.code, 'NOT_YOUR_TURN');

  makePlayingGame({
    id: 'not-turn-play',
    human: ['3', '4'],
    currentPlayerId: 'player-1',
  });
  const playWrongTurn = await request('POST', '/api/games/not-turn-play/play', { cards: ['3'] });
  assert.equal(playWrongTurn.status, 409);
  assert.equal(playWrongTurn.json.code, 'NOT_YOUR_TURN');
  const passWrongTurn = await request('POST', '/api/games/not-turn-play/pass');
  assert.equal(passWrongTurn.status, 409);
  assert.equal(passWrongTurn.json.code, 'NOT_YOUR_TURN');

  makePlayingGame({
    id: 'finished-game',
    human: ['3'],
    player1: ['4', '4'],
    player2: ['5', '5'],
    currentPlayerId: 'player-0',
    lastPlay: null,
  });
  const finish = await request('POST', '/api/games/finished-game/play', { cards: ['3'] });
  assert.equal(finish.status, 200);
  assert.equal(finish.json.game.phase, 'finished');
  assert.deepEqual(finish.json.game.winner, { side: 'landlord', playerId: 'player-0' });

  for (const [method, path, body] of [
    ['POST', '/api/games/finished-game/bid', { score: 1 }],
    ['POST', '/api/games/finished-game/play', { cards: ['3'] }],
    ['POST', '/api/games/finished-game/pass', undefined],
  ]) {
    const response = await request(method, path, body);
    assert.equal(response.status, 409, path);
    assert.equal(response.json.code, 'WRONG_PHASE', path);
    assert.equal(response.json.ok, false);
  }
});

test('5 个端点可完整打完多局，AI 连续合法行动且每步状态稳定', async () => {
  for (let gameIndex = 0; gameIndex < 3; gameIndex += 1) {
    const created = await request('POST', '/api/games');
    assert.equal(created.status, 201);
    const gameId = created.json.game.id;
    let current = created.json.game;
    let steps = 0;

    while (current.phase !== 'finished') {
      steps += 1;
      assert.ok(steps < 500, `第 ${gameIndex + 1} 局未在限定步数内结束`);
      assert.equal(current.currentPlayerId, 'player-0');

      let response;
      if (current.phase === 'bidding') {
        const score = chooseAiBid(current, 'player-0');
        response = await request('POST', `/api/games/${gameId}/bid`, { score });
      } else {
        const move = chooseAiMove(current, 'player-0');
        if (move === null) {
          response = await request('POST', `/api/games/${gameId}/pass`);
        } else {
          response = await request('POST', `/api/games/${gameId}/play`, { cards: move.cards });
        }
      }
      assert.equal(response.status, 200, JSON.stringify(response.json));
      assert.equal(response.json.ok, true);
      current = response.json.game;
      assert.ok(current.phase === 'finished' || current.currentPlayerId === 'player-0');
      assertEventLog(current.events);
    }

    assert.ok(current.winner);
    assert.equal(current.events[current.events.length - 1].type, 'finish');
    assert.equal(current.events[current.events.length - 1].playerId, current.winner.playerId);
    assert.equal(
      current.events[current.events.length - 1].winnerSide,
      current.winner.side,
    );

    const finalState = await request('GET', `/api/games/${gameId}`);
    assert.equal(finalState.status, 200);
    assert.deepEqual(finalState.json.game.winner, current.winner);
    assert.equal(finalState.json.game.phase, 'finished');
    assertEventLog(finalState.json.game.events);
  }
});
