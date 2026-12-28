import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HandArea } from './HandArea';

function HandHarness({ disabled = false }: { disabled?: boolean }) {
  const [selected, setSelected] = useState<number[]>([]);

  return (
    <HandArea
      hand={['3', '3', '4']}
      selected={selected}
      disabled={disabled}
      pending={false}
      identity="地主"
      onToggle={(index) =>
        setSelected((previous) =>
          previous.includes(index)
            ? previous.filter((item) => item !== index)
            : [...previous, index].sort((a, b) => a - b),
        )
      }
    />
  );
}

describe('HandArea', () => {
  it('同点数的两张牌按索引独立选中与取消', async () => {
    const user = userEvent.setup();
    render(<HandHarness />);

    const firstThree = screen.getByRole('button', { name: '3 第 1 张' });
    const secondThree = screen.getByRole('button', { name: '3 第 2 张' });
    const four = screen.getByRole('button', { name: '4 第 1 张' });

    await user.click(firstThree);
    expect(firstThree).toHaveAttribute('aria-pressed', 'true');
    expect(secondThree).toHaveAttribute('aria-pressed', 'false');
    expect(four).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('已选 1 张')).toBeInTheDocument();

    await user.click(secondThree);
    expect(firstThree).toHaveAttribute('aria-pressed', 'true');
    expect(secondThree).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('已选 2 张')).toBeInTheDocument();

    await user.click(firstThree);
    expect(firstThree).toHaveAttribute('aria-pressed', 'false');
    expect(secondThree).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('已选 1 张')).toBeInTheDocument();
  });

  it('禁用时不可选牌', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <HandArea
        hand={['3', '3', '4']}
        selected={[]}
        disabled
        pending={false}
        identity="农民"
        onToggle={onToggle}
      />,
    );

    const firstThree = screen.getByRole('button', { name: '3 第 1 张' });
    expect(firstThree).toBeDisabled();
    await user.click(firstThree);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('请求期间展示电脑思考中', () => {
    render(
      <HandArea
        hand={['3', '3', '4']}
        selected={[]}
        disabled
        pending
        identity="地主"
        onToggle={vi.fn()}
      />,
    );

    expect(screen.getByText('电脑思考中…')).toBeInTheDocument();
    expect(screen.getByText('3 张')).toBeInTheDocument();
  });
});
