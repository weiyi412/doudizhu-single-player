import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { BidScore, Phase } from '../types';
import { ActionBar } from './ActionBar';

interface Props {
  phase?: Phase;
  isHumanTurn?: boolean;
  pending?: boolean;
  currentBid?: number;
  highestBidderName?: string | null;
  selectedCount?: number;
  isLeading?: boolean;
  onBid?: (score: BidScore) => void;
  onPlay?: () => void;
  onPass?: () => void;
  onRestart?: () => void;
}

function renderActionBar(overrides: Props = {}) {
  const props: Required<Props> = {
    phase: 'bidding',
    isHumanTurn: true,
    pending: false,
    currentBid: 0,
    highestBidderName: null,
    selectedCount: 0,
    isLeading: false,
    onBid: vi.fn(),
    onPlay: vi.fn(),
    onPass: vi.fn(),
    onRestart: vi.fn(),
    ...overrides,
  };

  render(<ActionBar {...props} />);
  return props;
}

describe('ActionBar', () => {
  it('叫分：不叫始终可点，正分必须高于 currentBid', async () => {
    const user = userEvent.setup();
    const props = renderActionBar({ currentBid: 2, highestBidderName: '电脑A' });

    expect(screen.getByText(/当前最高 2 分（电脑A）/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '不叫' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '1 分' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '2 分' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '3 分' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: '3 分' }));
    await user.click(screen.getByRole('button', { name: '不叫' }));
    expect(props.onBid).toHaveBeenNthCalledWith(1, 3);
    expect(props.onBid).toHaveBeenNthCalledWith(2, 0);
  });

  it('出牌：首出时不出禁用，未选牌时出牌禁用', () => {
    renderActionBar({
      phase: 'playing',
      isLeading: true,
      selectedCount: 0,
    });

    expect(screen.getByRole('button', { name: '不出' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '出牌' })).toBeDisabled();
    expect(screen.getByText('你是首出，必须出牌')).toBeInTheDocument();
  });

  it('出牌：跟牌并选中牌后可出牌或不出', async () => {
    const user = userEvent.setup();
    const props = renderActionBar({
      phase: 'playing',
      isLeading: false,
      selectedCount: 2,
    });

    const passButton = screen.getByRole('button', { name: '不出' });
    const playButton = screen.getByRole('button', { name: '出牌（已选 2 张）' });
    expect(passButton).toBeEnabled();
    expect(playButton).toBeEnabled();

    await user.click(passButton);
    await user.click(playButton);
    expect(props.onPass).toHaveBeenCalledTimes(1);
    expect(props.onPlay).toHaveBeenCalledTimes(1);
  });

  it('请求中全部按钮禁用并显示电脑思考中', () => {
    renderActionBar({
      phase: 'playing',
      selectedCount: 2,
      pending: true,
    });

    expect(screen.getByText('电脑思考中…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '不出' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '出牌（已选 2 张）' })).toBeDisabled();
  });

  it('终局显示再来一局', async () => {
    const user = userEvent.setup();
    const props = renderActionBar({ phase: 'finished', isHumanTurn: false });

    await user.click(screen.getByRole('button', { name: '再来一局' }));
    expect(props.onRestart).toHaveBeenCalledTimes(1);
  });
});
