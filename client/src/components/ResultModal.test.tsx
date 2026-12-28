import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createPlayingGame, makePlayers } from '../test/fixtures';
import { ResultModal } from './ResultModal';

describe('ResultModal', () => {
  it.each([
    {
      name: '地主获胜且人类是地主',
      landlordId: 'player-0',
      winnerSide: 'landlord' as const,
      winnerId: 'player-0',
      headline: '胜利',
      subtitle: '地主获胜',
      identity: '地主',
      winnerName: '你',
    },
    {
      name: '农民获胜且人类是农民',
      landlordId: 'player-1',
      winnerSide: 'peasants' as const,
      winnerId: 'player-2',
      headline: '胜利',
      subtitle: '农民获胜',
      identity: '农民',
      winnerName: '电脑B',
    },
    {
      name: '地主获胜且人类是农民',
      landlordId: 'player-1',
      winnerSide: 'landlord' as const,
      winnerId: 'player-1',
      headline: '惜败',
      subtitle: '地主获胜',
      identity: '农民',
      winnerName: '电脑A',
    },
  ])('$name 时展示正确结论与身份', ({ landlordId, winnerSide, winnerId, headline, subtitle, identity, winnerName }) => {
    const game = createPlayingGame({
      phase: 'finished',
      landlordId,
      players: makePlayers(['3', '4', '5'], landlordId),
      winner: { side: winnerSide, playerId: winnerId },
    });
    const human = game.players[0];

    render(
      <ResultModal
        open
        game={game}
        human={human}
        pending={false}
        onRestart={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: '对局结束' });
    expect(within(dialog).getByText(headline)).toBeInTheDocument();
    expect(within(dialog).getByText(subtitle)).toBeInTheDocument();
    expect(within(dialog).getByText('你的身份')).toBeInTheDocument();
    expect(within(dialog).getAllByText(identity).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText(winnerName).length).toBeGreaterThan(0);
  });

  it('查看牌桌关闭弹层，再来一局触发重开', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onRestart = vi.fn();
    const game = createPlayingGame({
      phase: 'finished',
      landlordId: 'player-0',
      players: makePlayers(['3', '4', '5'], 'player-0'),
      winner: { side: 'landlord', playerId: 'player-0' },
    });

    render(
      <ResultModal
        open
        game={game}
        human={game.players[0]}
        pending={false}
        onRestart={onRestart}
        onClose={onClose}
      />,
    );

    await user.click(screen.getByRole('button', { name: '查看牌桌' }));
    await user.click(screen.getByRole('button', { name: '再来一局' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('新局请求期间禁用弹层按钮并展示洗牌文案', () => {
    const game = createPlayingGame({
      phase: 'finished',
      landlordId: 'player-0',
      players: makePlayers(['3', '4', '5'], 'player-0'),
      winner: { side: 'landlord', playerId: 'player-0' },
    });

    render(
      <ResultModal
        open
        game={game}
        human={game.players[0]}
        pending
        onRestart={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: '查看牌桌' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '正在洗牌…' })).toBeDisabled();
  });
});
