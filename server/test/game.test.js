import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, RANK_VALUE, createDeck, sortCards, countByRank } from '../src/cards.js';
import { analyzePattern, canBeat, findAllPatterns } from '../src/patterns.js';
import { chooseAiBid, chooseAiMove } from '../src/ai.js';
import {
  HUMAN_ID,
  PLAYER_IDS,
  GameError,
  advanceAi,
  applyBid,
  applyPass,
  applyPlay,
  createGame,
  toPublicState,
} from '../src/game.js';

function assertGameError(fn, code) {
  assert.throws(fn, (error) => error instanceof GameError && error.code === code);
}

function nextPlayerId(playerId) {
  return PLAYER_IDS[(PLAYER_IDS.indexOf(playerId) + 1) % PLAYER_IDS.length];
}

function makePlayingGame({
  human = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'],
  player1 = ['3', '3', '3'],
  player2 = ['4', '4', '4'],
  landlordId = 'player-0',
  currentPlayerId = 'player-0',
  lastPlay = null,
  passCount = 0,
} = {}) {
  const game = createGame({ seed: 42 });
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
  return game;
}

function sortedHand(cards) {
  return sortCards(cards);
}

function combinedDeckCounts(hands, bottomCards) {
  const counts = countByRank([...hands.flat(), ...bottomCards]);
  return [...counts.entries()].sort(([a], [b]) => RANK_VALUE[a] - RANK_VALUE[b]);
}

test('创建对局：发牌 17+17+17+3、54 张牌完整、手牌升序、AI 手牌不暴露', () => {
  const deckCounts = combinedDeckCounts([createDeck()], []);
  let firstFingerprint = null;

  for (let seed = 1; seed <= 20; seed += 1) {
    const game = createGame({ seed });
    const hands = game.players.map((player) => player.hand);
    assert.deepEqual(hands.map((hand) => hand.length), [17, 17, 17]);
    assert.equal(game.bottomCards.length, 3);
    assert.deepEqual(combinedDeckCounts(hands, game.bottomCards), deckCounts);
    for (const hand of hands) {
      assert.deepEqual(hand, sortedHand(hand));
    }
    assert.equal(game.phase, 'bidding');
    assert.equal(game.round, 1);
    assert.equal(game.currentPlayerId, 'player-0');
    assert.equal(game.landlordId, null);
    assert.deepEqual(game.bidding, { currentBid: 0, highestBidderId: null, bids: [] });
    assert.equal(game.lastPlay, null);
    assert.equal(game.passCount, 0);
    assert.equal(game.winner, null);
    assert.deepEqual(game.events, []);

    const publicState = toPublicState(game);
    assert.equal(publicState.humanPlayerId, 'player-0');
    assert.deepEqual(publicState.bottomCards, []);
    assert.deepEqual(publicState.players[0].hand, hands[0]);
    assert.equal(publicState.players[1].hand, undefined);
    assert.equal(publicState.players[2].hand, undefined);
    assert.equal(publicState.players[1].handCount, 17);
    assert.equal(publicState.players[2].handCount, 17);

    const fingerprint = hands[0].join(',');
    if (firstFingerprint === null) firstFingerprint = fingerprint;
    else if (seed > 1) assert.notEqual(fingerprint, firstFingerprint);
  }
});

test('叫分：人类叫 3 分立即成为地主并获得 3 张底牌（20/17/17）', () => {
  const game = createGame({ seed: 1 });
  const bottomCards = [...game.bottomCards];
  const humanHandBefore = [...game.players[0].hand];
  applyBid(game, 'player-0', 3);

  assert.equal(game.phase, 'playing');
  assert.equal(game.landlordId, 'player-0');
  assert.equal(game.currentPlayerId, 'player-0');
  assert.equal(game.players[0].isLandlord, true);
  assert.equal(game.players[1].isLandlord, false);
  assert.equal(game.players[2].isLandlord, false);
  assert.equal(game.players[0].hand.length, 20);
  assert.equal(game.players[1].hand.length, 17);
  assert.equal(game.players[2].hand.length, 17);
  assert.deepEqual(game.players[0].hand, sortedHand([...humanHandBefore, ...bottomCards]));
  for (const card of bottomCards) {
    assert.ok(game.players[0].hand.includes(card));
  }
  assert.deepEqual(game.bidding.bids, [{ playerId: 'player-0', score: 3 }]);
  assert.equal(game.bidding.currentBid, 3);
  assert.equal(game.bidding.highestBidderId, 'player-0');
  assert.deepEqual(game.events, [
    { seq: 1, type: 'bid', playerId: 'player-0', score: 3 },
  ]);
  assert.equal(game.lastPlay, null);
  assert.equal(game.passCount, 0);

  const publicState = toPublicState(game);
  assert.equal(publicState.bottomCards.length, 3);
  assert.deepEqual(publicState.bottomCards, bottomCards);
  assert.equal(publicState.players[0].handCount, 20);
});

test('叫分：非法分数、低于当前最高分、错误阶段与非当前玩家', () => {
  const game = createGame({ seed: 2 });
  for (const badScore of [4, -1, 1.5, '1', null, undefined, NaN]) {
    assertGameError(() => applyBid(game, 'player-0', badScore), 'INVALID_BID');
  }

  game.currentPlayerId = 'player-1';
  assertGameError(() => applyBid(game, 'player-0', 1), 'NOT_YOUR_TURN');
  game.currentPlayerId = 'player-0';

  const game2 = createGame({ seed: 3 });
  game2.bidding.currentBid = 2;
  game2.bidding.highestBidderId = 'player-1';
  game2.bidding.bids = [{ playerId: 'player-1', score: 2 }];
  assertGameError(() => applyBid(game2, 'player-0', 2), 'INVALID_BID');
  assertGameError(() => applyBid(game2, 'player-0', 1), 'INVALID_BID');
  applyBid(game2, 'player-0', 3);
  assert.equal(game2.phase, 'playing');
  assert.equal(game2.landlordId, 'player-0');

  const biddingGame = createGame({ seed: 4 });
  assertGameError(() => applyPlay(biddingGame, 'player-0', ['3']), 'WRONG_PHASE');
  assertGameError(() => applyPass(biddingGame, 'player-0'), 'WRONG_PHASE');
  applyBid(biddingGame, 'player-0', 3);
  assertGameError(() => applyBid(biddingGame, 'player-0', 0), 'WRONG_PHASE');
});

test('叫分：人类叫分后 AI 同步推进，叫分全部合法且状态稳定', () => {
  let aiPositiveBids = 0;
  let aiZeroBids = 0;
  let sawPlaying = false;

  for (let seed = 1; seed <= 40; seed += 1) {
    const game = createGame({ seed });
    applyBid(game, HUMAN_ID, 0);
    advanceAi(game);

    assert.ok(game.phase === 'finished' || game.currentPlayerId === HUMAN_ID);
    if (game.phase === 'playing' || game.phase === 'finished') {
      sawPlaying = true;
      assert.ok(game.landlordId);
      assert.equal(game.players.find((p) => p.id === game.landlordId).isLandlord, true);
      const playedCount = game.events
        .filter((event) => event.type === 'play')
        .reduce((sum, event) => sum + event.cards.length, 0);
      assert.equal(
        game.players.reduce((sum, player) => sum + player.hand.length, 0) + playedCount,
        54,
        '对局进行中手牌与已出牌总数守恒',
      );
    } else {
      assert.equal(game.phase, 'bidding');
      assert.equal(game.round, 2);
      assert.equal(game.currentPlayerId, HUMAN_ID);
      assert.equal(game.landlordId, null);
      assert.deepEqual(toPublicState(game).bottomCards, []);
    }

    let currentBid = 0;
    for (const event of game.events) {
      if (event.type === 'bid') {
        assert.ok(Number.isInteger(event.score) && event.score >= 0 && event.score <= 3);
        assert.ok(event.score === 0 || event.score > currentBid);
        if (event.score > 0) currentBid = event.score;
        if (event.playerId === 'player-1' || event.playerId === 'player-2') {
          if (event.score > 0) aiPositiveBids += 1;
          else aiZeroBids += 1;
        }
      } else if (event.type === 'redeal') {
        currentBid = 0;
      }
    }
  }

  assert.equal(sawPlaying, true);
  assert.ok(aiPositiveBids > 0, 'AI 应该会叫分');
  assert.ok(aiZeroBids > 0, 'AI 也应该会不叫');
});

test('叫分：三家都不叫则重新洗牌发牌进入第 2 轮', () => {
  const game = createGame({ seed: 7 });
  const oldHands = game.players.map((player) => [...player.hand]);
  game.players[1].hand = sortedHand(['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6', '7', '7', '7', '8', '8']);
  game.players[2].hand = sortedHand(['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6', '7', '7', '7', '9', '9']);

  applyBid(game, HUMAN_ID, 0);
  assert.equal(game.currentPlayerId, 'player-1');
  advanceAi(game);

  assert.equal(game.phase, 'bidding');
  assert.equal(game.round, 2);
  assert.equal(game.currentPlayerId, HUMAN_ID);
  assert.equal(game.landlordId, null);
  assert.deepEqual(game.bidding, { currentBid: 0, highestBidderId: null, bids: [] });
  assert.deepEqual(game.events.map((event) => event.type), ['bid', 'bid', 'bid', 'redeal']);
  assert.deepEqual(game.events.slice(0, 3).map((event) => event.score), [0, 0, 0]);
  assert.deepEqual(game.events.map((event) => event.seq), [1, 2, 3, 4]);
  assert.deepEqual(game.players.map((player) => player.hand.length), [17, 17, 17]);
  assert.equal(game.bottomCards.length, 3);
  assert.deepEqual(
    combinedDeckCounts(game.players.map((player) => player.hand), game.bottomCards),
    combinedDeckCounts([createDeck()], []),
  );
  assert.deepEqual(toPublicState(game).bottomCards, []);
  assert.notDeepEqual(game.players[0].hand, oldHands[0]);

  applyBid(game, HUMAN_ID, 3);
  assert.equal(game.phase, 'playing');
  assert.equal(game.landlordId, 'player-0');
  assert.equal(game.players[0].hand.length, 20);
});

test('叫分：第 3 轮电脑A被迫叫 1 分，保证叫分结束不无限重发', () => {
  const game = createGame({ seed: 8 });
  game.round = 3;
  game.players[1].hand = sortedHand(['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6', '7', '7', '7', '8', '8']);
  game.players[2].hand = sortedHand(['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6', '7', '7', '7', '9', '9']);
  applyBid(game, HUMAN_ID, 0);
  advanceAi(game);

  const bidEvents = game.events.filter((event) => event.type === 'bid');
  assert.deepEqual(
    bidEvents.map((event) => [event.playerId, event.score]),
    [['player-0', 0], ['player-1', 1], ['player-2', 0]],
  );
  assert.equal(game.events.some((event) => event.type === 'redeal'), false);
  assert.equal(game.phase, 'playing');
  assert.equal(game.landlordId, 'player-1');
  assert.equal(game.players[1].isLandlord, true);
  assert.equal(game.currentPlayerId, HUMAN_ID);
  assert.equal(game.players[0].hand.length, 17);
  assert.ok(game.players[1].hand.length + game.players[2].hand.length <= 37);
});

test('出牌：合法首出移除手牌、更新 lastPlay 并轮转到下家', () => {
  const game = makePlayingGame({ human: ['3', '4', '5'] });
  applyPlay(game, 'player-0', ['3']);

  assert.deepEqual(game.lastPlay, {
    playerId: 'player-0',
    cards: ['3'],
    pattern: analyzePattern(['3']),
  });
  assert.equal(game.passCount, 0);
  assert.equal(game.currentPlayerId, 'player-1');
  assert.deepEqual(game.players[0].hand, ['4', '5']);
  assert.deepEqual(game.events, [{
    seq: 1,
    type: 'play',
    playerId: 'player-0',
    cards: ['3'],
    pattern: analyzePattern(['3']),
  }]);
});

test('出牌：INVALID_CARDS / INVALID_CARD_TYPE / CANNOT_BEAT / NOT_YOUR_TURN', () => {
  const game = makePlayingGame({ human: ['3', '4'] });
  assertGameError(() => applyPlay(game, 'player-0', []), 'INVALID_CARDS');
  assertGameError(() => applyPlay(game, 'player-0', ['5']), 'INVALID_CARDS');
  assertGameError(() => applyPlay(game, 'player-0', ['3', '3']), 'INVALID_CARDS');
  assertGameError(() => applyPlay(game, 'player-0', ['3', '4']), 'INVALID_CARD_TYPE');

  game.currentPlayerId = 'player-1';
  assertGameError(() => applyPlay(game, 'player-0', ['3']), 'NOT_YOUR_TURN');
  assertGameError(() => applyPass(game, 'player-0'), 'NOT_YOUR_TURN');
  assertGameError(() => applyBid(game, 'player-0', 1), 'WRONG_PHASE');

  const following = makePlayingGame({
    human: ['3', 'A'],
    currentPlayerId: 'player-0',
    lastPlay: { playerId: 'player-1', cards: ['K'], pattern: analyzePattern(['K']) },
  });
  assertGameError(() => applyPlay(following, 'player-0', ['3']), 'CANNOT_BEAT');
  applyPlay(following, 'player-0', ['A']);
  assert.equal(following.lastPlay.playerId, 'player-0');
  assert.equal(following.lastPlay.pattern.mainRank, 'A');
});

test('出牌：炸弹压普通牌、火箭压炸弹、火箭不可压、四带二不能压炸弹', () => {
  const straight = analyzePattern(['3', '4', '5', '6', '7']);
  const game = makePlayingGame({
    human: ['9', '9', '9', '9', '3'],
    lastPlay: { playerId: 'player-1', cards: ['3', '4', '5', '6', '7'], pattern: straight },
  });
  applyPlay(game, 'player-0', ['9', '9', '9', '9']);
  assert.equal(game.lastPlay.pattern.type, 'BOMB');
  assert.deepEqual(game.players[0].hand, ['3']);

  const rocketGame = makePlayingGame({
    human: ['小王', '大王', '3'],
    lastPlay: { playerId: 'player-1', cards: ['9', '9', '9', '9'], pattern: analyzePattern(['9', '9', '9', '9']) },
  });
  applyPlay(rocketGame, 'player-0', ['小王', '大王']);
  assert.equal(rocketGame.lastPlay.pattern.type, 'ROCKET');

  const blockedByRocket = makePlayingGame({
    human: ['9', '9', '9', '9'],
    lastPlay: { playerId: 'player-1', cards: ['小王', '大王'], pattern: analyzePattern(['小王', '大王']) },
  });
  assertGameError(() => applyPlay(blockedByRocket, 'player-0', ['9', '9', '9', '9']), 'CANNOT_BEAT');

  const fourTwoVsBomb = makePlayingGame({
    human: ['6', '6', '6', '6', '8', '9'],
    lastPlay: { playerId: 'player-1', cards: ['3', '3', '3', '3'], pattern: analyzePattern(['3', '3', '3', '3']) },
  });
  assertGameError(
    () => applyPlay(fourTwoVsBomb, 'player-0', ['6', '6', '6', '6', '8', '9']),
    'CANNOT_BEAT',
  );
});

test('Pass：首出不能 Pass；连续两人 Pass 后清空 lastPlay 并回到上一手出牌者', () => {
  const game = makePlayingGame({
    human: ['4', '4'],
    player1: ['3', '3'],
    player2: ['3', '3'],
    landlordId: 'player-0',
    currentPlayerId: 'player-0',
    lastPlay: null,
  });
  assertGameError(() => applyPass(game, 'player-0'), 'CANNOT_PASS_WHEN_LEADING');

  applyPlay(game, 'player-0', ['4']);
  assert.equal(game.currentPlayerId, 'player-1');
  advanceAi(game);

  assert.equal(game.lastPlay, null);
  assert.equal(game.passCount, 0);
  assert.equal(game.currentPlayerId, 'player-0');
  assert.deepEqual(game.players[1].hand, ['3', '3']);
  assert.deepEqual(game.players[2].hand, ['3', '3']);
  assert.deepEqual(game.events.map((event) => event.type), ['play', 'pass', 'pass']);
  assert.deepEqual(game.events.map((event) => event.playerId), ['player-0', 'player-1', 'player-2']);

  assertGameError(() => applyPass(game, 'player-0'), 'CANNOT_PASS_WHEN_LEADING');
  applyPlay(game, 'player-0', ['4']);
  assert.equal(game.phase, 'finished');
  assert.deepEqual(game.winner, { side: 'landlord', playerId: 'player-0' });
  assert.deepEqual(game.events[game.events.length - 1], {
    seq: 5,
    type: 'finish',
    playerId: 'player-0',
    winnerSide: 'landlord',
  });
  assert.equal(game.currentPlayerId, 'player-0');

  assertGameError(() => applyBid(game, 'player-0', 1), 'WRONG_PHASE');
  assertGameError(() => applyPlay(game, 'player-0', ['4']), 'WRONG_PHASE');
  assertGameError(() => applyPass(game, 'player-0'), 'WRONG_PHASE');
});

test('Pass：AI 领出后人类 Pass，两人 Pass 后由该 AI 重新首出', () => {
  const game = makePlayingGame({
    human: ['3', '3'],
    player1: ['5', '6', '7'],
    player2: ['3', '3'],
    landlordId: 'player-1',
    currentPlayerId: 'player-1',
  });
  advanceAi(game);

  assert.equal(game.lastPlay.playerId, 'player-1');
  assert.deepEqual(game.lastPlay.cards, ['5']);
  assert.equal(game.passCount, 1);
  assert.equal(game.currentPlayerId, 'player-0');
  assert.deepEqual(game.players[1].hand, ['6', '7']);

  applyPass(game, 'player-0');
  assert.equal(game.lastPlay, null);
  assert.equal(game.passCount, 0);
  assert.equal(game.currentPlayerId, 'player-1');
  advanceAi(game);

  assert.deepEqual(game.events.map((event) => [event.type, event.playerId]), [
    ['play', 'player-1'],
    ['pass', 'player-2'],
    ['pass', 'player-0'],
    ['play', 'player-1'],
    ['pass', 'player-2'],
  ]);
  assert.equal(game.lastPlay.playerId, 'player-1');
  assert.deepEqual(game.lastPlay.cards, ['6']);
  assert.equal(game.passCount, 1);
  assert.equal(game.currentPlayerId, 'player-0');
});

test('AI 策略：首出必须出牌；跟牌能压则出、不能压才 Pass', () => {
  const leading = makePlayingGame({
    human: ['3', '3'],
    player1: ['3'],
    player2: ['4', '4'],
    landlordId: 'player-1',
    currentPlayerId: 'player-1',
  });
  advanceAi(leading);
  assert.equal(leading.events[0].type, 'play');
  assert.equal(leading.events[0].playerId, 'player-1');
  assert.deepEqual(leading.events[0].cards, ['3']);
  assert.equal(leading.winner.side, 'landlord');

  const canBeat = makePlayingGame({
    human: ['5', '5', '3'],
    player1: ['7', '7', '9'],
    player2: ['3', '3'],
    landlordId: 'player-0',
    currentPlayerId: 'player-0',
  });
  applyPlay(canBeat, 'player-0', ['5', '5']);
  advanceAi(canBeat);
  assert.deepEqual(canBeat.events[1], {
    seq: 2,
    type: 'play',
    playerId: 'player-1',
    cards: ['7', '7'],
    pattern: analyzePattern(['7', '7']),
  });
  assert.deepEqual(canBeat.events[2], { seq: 3, type: 'pass', playerId: 'player-2' });
  assert.equal(canBeat.currentPlayerId, 'player-0');

  const cannotBeat = makePlayingGame({
    human: ['A', 'A'],
    player1: ['3', '3'],
    player2: ['4', '4'],
    landlordId: 'player-0',
    currentPlayerId: 'player-0',
  });
  applyPlay(cannotBeat, 'player-0', ['A']);
  advanceAi(cannotBeat);
  assert.deepEqual(cannotBeat.events.map((event) => event.type), ['play', 'pass', 'pass']);
  assert.equal(cannotBeat.lastPlay, null);
  assert.equal(cannotBeat.currentPlayerId, 'player-0');
  assert.deepEqual(cannotBeat.players[0].hand, ['A']);
});

test('AI 策略：手牌有多余牌时仍能首出/跟出飞机（不带与带对）', () => {
  const leadAirplane = makePlayingGame({
    human: ['8', '8'],
    player1: ['3', '3', '3', '4', '4', '4', '9'],
    player2: ['5', '5'],
    landlordId: 'player-1',
    currentPlayerId: 'player-1',
  });
  advanceAi(leadAirplane);
  assert.deepEqual(leadAirplane.events[0].cards, ['3', '3', '3', '4', '4', '4']);
  assert.equal(leadAirplane.events[0].pattern.type, 'AIRPLANE');
  assert.equal(leadAirplane.events[0].pattern.wingType, 'none');

  const followAirplane = makePlayingGame({
    human: ['3', '3', '3', '4', '4', '4', '8'],
    player1: ['5', '5', '5', '6', '6', '6', '9'],
    player2: ['7', '7'],
    landlordId: 'player-0',
    currentPlayerId: 'player-0',
  });
  applyPlay(followAirplane, 'player-0', ['3', '3', '3', '4', '4', '4']);
  advanceAi(followAirplane);
  assert.deepEqual(followAirplane.events[1].cards, ['5', '5', '5', '6', '6', '6']);
  assert.equal(followAirplane.events[1].pattern.mainRank, '6');
  assert.equal(followAirplane.events[2].type, 'pass');
  assert.equal(followAirplane.currentPlayerId, 'player-0');

  const followPairWings = makePlayingGame({
    human: ['3', '3', '3', '4', '4', '4', '7', '7', '8', '8', '2'],
    player1: ['5', '5', '5', '6', '6', '6', '9', '9', '10', '10', 'J'],
    player2: ['3', '3'],
    landlordId: 'player-0',
    currentPlayerId: 'player-0',
  });
  applyPlay(followPairWings, 'player-0', ['3', '3', '3', '4', '4', '4', '7', '7', '8', '8']);
  advanceAi(followPairWings);
  assert.deepEqual(
    followPairWings.events[1].cards,
    ['5', '5', '5', '6', '6', '6', '9', '9', '10', '10'],
  );
  assert.equal(followPairWings.events[1].pattern.wingType, 'pair');
  assert.equal(followPairWings.events[1].pattern.mainRank, '6');
  assert.equal(followPairWings.events[2].type, 'pass');
});

test('胜负判定：人类农民出完、AI 农民出完、AI 地主出完', () => {
  const humanPeasantWin = makePlayingGame({
    human: ['3'],
    player1: ['5', '5', '5'],
    player2: ['4', '4'],
    landlordId: 'player-1',
    currentPlayerId: 'player-0',
  });
  applyPlay(humanPeasantWin, 'player-0', ['3']);
  assert.equal(humanPeasantWin.phase, 'finished');
  assert.deepEqual(humanPeasantWin.winner, { side: 'peasants', playerId: 'player-0' });
  assert.deepEqual(
    humanPeasantWin.events.map((event) => event.type),
    ['play', 'finish'],
  );
  assert.deepEqual(humanPeasantWin.events[1], {
    seq: 2,
    type: 'finish',
    playerId: 'player-0',
    winnerSide: 'peasants',
  });
  assert.equal(humanPeasantWin.currentPlayerId, 'player-0');

  const aiPeasantWin = makePlayingGame({
    human: ['3', '3'],
    player1: ['5', '5'],
    player2: ['7'],
    landlordId: 'player-1',
    currentPlayerId: 'player-2',
  });
  advanceAi(aiPeasantWin);
  assert.equal(aiPeasantWin.phase, 'finished');
  assert.deepEqual(aiPeasantWin.winner, { side: 'peasants', playerId: 'player-2' });
  assert.deepEqual(aiPeasantWin.events.map((event) => event.type), ['play', 'finish']);
  assert.equal(aiPeasantWin.events[1].winnerSide, 'peasants');
  assert.equal(aiPeasantWin.currentPlayerId, 'player-2');

  const aiLandlordWin = makePlayingGame({
    human: ['3', '3'],
    player1: ['8'],
    player2: ['3', '3'],
    landlordId: 'player-1',
    currentPlayerId: 'player-1',
  });
  advanceAi(aiLandlordWin);
  assert.equal(aiLandlordWin.phase, 'finished');
  assert.deepEqual(aiLandlordWin.winner, { side: 'landlord', playerId: 'player-1' });
  assert.deepEqual(aiLandlordWin.events.map((event) => event.type), ['play', 'finish']);
  assert.equal(aiLandlordWin.events[1].winnerSide, 'landlord');
});

function assertEventLog(events, finalWinner) {
  assert.ok(events.length > 0);
  events.forEach((event, index) => {
    assert.equal(event.seq, index + 1);
  });
  let expectedTurn = 'player-0';
  let currentBid = 0;
  let bidsInRound = 0;
  let highestBidder = null;
  let bidding = true;
  let lastPlayEvent = null;
  let passCount = 0;
  let landlordId = null;
  let finishEvent = null;
  let redealCount = 0;

  for (const event of events) {
    if (event.type === 'bid') {
      assert.equal(bidding, true);
      assert.equal(event.playerId, expectedTurn);
      assert.ok(Number.isInteger(event.score) && event.score >= 0 && event.score <= 3);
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
      assert.equal(bidsInRound, 3);
      assert.equal(currentBid, 0);
      redealCount += 1;
      expectedTurn = 'player-0';
      currentBid = 0;
      bidsInRound = 0;
      highestBidder = null;
      lastPlayEvent = null;
      passCount = 0;
    } else if (event.type === 'play') {
      assert.equal(bidding, false);
      assert.equal(event.playerId, expectedTurn);
      const interpretations = findAllPatterns(event.cards);
      assert.ok(
        interpretations.some((pattern) => JSON.stringify(pattern) === JSON.stringify(event.pattern)),
        `play event ${event.seq} pattern must be a valid interpretation`,
      );
      if (lastPlayEvent !== null) {
        assert.equal(
          canBeat(event.pattern, lastPlayEvent.pattern),
          true,
          `play event ${event.seq} must beat last play`,
        );
      }
      lastPlayEvent = event;
      passCount = 0;
      expectedTurn = nextPlayerId(event.playerId);
    } else if (event.type === 'pass') {
      assert.equal(bidding, false);
      assert.equal(event.playerId, expectedTurn);
      assert.ok(lastPlayEvent !== null, '首出不能 Pass');
      assert.notEqual(event.playerId, lastPlayEvent.playerId);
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
      finishEvent = event;
      break;
    } else {
      assert.fail(`未知事件类型 ${event.type}`);
    }
  }

  assert.ok(finishEvent, '完整对局必须包含 finish 事件');
  assert.equal(events[events.length - 1], finishEvent);
  assert.deepEqual(finalWinner, {
    side: finishEvent.winnerSide,
    playerId: finishEvent.playerId,
  });
  return { redealCount, landlordId };
}

test('AI 完整对局模拟：60 个随机种子均能合法走完，无状态卡死', () => {
  let landlordWins = 0;
  let peasantWins = 0;
  let totalRedeals = 0;
  let totalPlays = 0;
  let totalPasses = 0;
  let totalBids = 0;

  for (let seed = 1; seed <= 60; seed += 1) {
    const deckCounts = combinedDeckCounts([createDeck()], []);
    const game = createGame({ seed });
    let steps = 0;
    while (game.phase !== 'finished') {
      steps += 1;
      assert.ok(steps < 500, `seed ${seed} 对局未在限定步数内结束`);
      const playerId = game.currentPlayerId;
      if (game.phase === 'bidding') {
        applyBid(game, playerId, chooseAiBid(game, playerId));
      } else {
        const move = chooseAiMove(game, playerId);
        if (move === null) applyPass(game, playerId);
        else applyPlay(game, playerId, move.cards);
      }
    }

    assert.equal(game.phase, 'finished');
    assert.ok(game.winner);
    assert.equal(game.winner.playerId, game.events[game.events.length - 2].playerId);
    assert.equal(game.players.find((player) => player.id === game.winner.playerId).hand.length, 0);
    for (const player of game.players) {
      assert.ok(player.hand.length >= 0);
    }
    const rawCounts = countByRank([
      ...game.players.flatMap((player) => player.hand),
      ...game.events.filter((event) => event.type === 'play').flatMap((event) => event.cards),
    ]);
    assert.deepEqual(
      [...rawCounts.entries()].sort(([a], [b]) => RANK_VALUE[a] - RANK_VALUE[b]),
      deckCounts,
    );

    const stats = assertEventLog(game.events, game.winner);
    totalRedeals += stats.redealCount;
    if (game.winner.side === 'landlord') landlordWins += 1;
    else peasantWins += 1;
    totalPlays += game.events.filter((event) => event.type === 'play').length;
    totalPasses += game.events.filter((event) => event.type === 'pass').length;
    totalBids += game.events.filter((event) => event.type === 'bid').length;
  }

  assert.equal(landlordWins + peasantWins, 60);
  assert.ok(landlordWins > 0, '应当出现地主获胜的对局');
  assert.ok(peasantWins > 0, '应当出现农民获胜的对局');
  assert.ok(totalBids > 0);
  assert.ok(totalPlays > 0);
  assert.ok(totalPasses > 0);
  assert.ok(totalRedeals >= 0);
});
