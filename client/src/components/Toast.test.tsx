import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastRegion } from './Toast';

afterEach(() => {
  vi.useRealTimers();
});

describe('ToastRegion', () => {
  it('同一时刻只显示一条错误，展示后端原文与错误码，可手动关闭', async () => {
    const user = userEvent.setup();
    const onDismissError = vi.fn();
    const onDismissNotice = vi.fn();

    render(
      <ToastRegion
        error={{ code: 'CANNOT_BEAT', message: '所选牌压不过上一手牌' }}
        notice="三家都不叫，已重新发牌"
        onDismissError={onDismissError}
        onDismissNotice={onDismissNotice}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('所选牌压不过上一手牌');
    expect(alert).toHaveTextContent('CANNOT_BEAT');
    expect(screen.queryByText('三家都不叫，已重新发牌')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '关闭提示' }));
    expect(onDismissError).toHaveBeenCalledTimes(1);
    expect(onDismissNotice).not.toHaveBeenCalled();
  });

  it('错误提示 4 秒后自动关闭', () => {
    vi.useFakeTimers();
    const onDismissError = vi.fn();

    render(
      <ToastRegion
        error={{ code: 'WRONG_PHASE', message: '当前阶段不能出牌' }}
        notice={null}
        onDismissError={onDismissError}
        onDismissNotice={vi.fn()}
      />,
    );

    expect(onDismissError).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(onDismissError).toHaveBeenCalledTimes(1);
  });

  it('无错误时显示信息提示', () => {
    render(
      <ToastRegion
        error={null}
        notice="三家都不叫，已重新发牌（第 2 轮）"
        onDismissError={vi.fn()}
        onDismissNotice={vi.fn()}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('三家都不叫，已重新发牌（第 2 轮）');
  });
});
