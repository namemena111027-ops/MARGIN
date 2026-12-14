import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
import { Modal } from './Modal';

// Exit animations collapse to 0 ms so unmount happens on the next tick.
document.documentElement.dataset.motion = 'reduce';

function Harness({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const [inner, setInner] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>開啟</button>
      <Modal
        open={open}
        onClose={() => {
          onClose?.();
          setOpen(false);
        }}
        title="測試對話框"
        description="說明文字"
        footer={<button onClick={() => setInner(true)}>開啟第二層</button>}
      >
        <input data-autofocus aria-label="第一個欄位" />
      </Modal>
      <Modal open={inner} onClose={() => setInner(false)} title="第二層">
        <button data-autofocus>第二層按鈕</button>
      </Modal>
    </>
  );
}

describe('Modal', () => {
  it('is a labelled modal dialog and moves focus inside on open', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: '開啟' }));
    const dialog = screen.getByRole('dialog', { name: '測試對話框' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('說明文字');
    expect(screen.getByLabelText('第一個欄位')).toHaveFocus();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const trigger = screen.getByRole('button', { name: '開啟' });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('Escape closes only the top-most dialog when dialogs are stacked', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: '開啟' }));
    await user.click(screen.getByRole('button', { name: '開啟第二層' }));
    expect(screen.getByRole('button', { name: '第二層按鈕' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: '第二層' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: '測試對話框' })).toBeInTheDocument();
  });

  it('marks the page behind the dialog inert while open', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);
    const user = userEvent.setup();
    render(<Harness />, { container: root });
    await user.click(screen.getByRole('button', { name: '開啟' }));
    expect(root.inert).toBe(true);
    await user.keyboard('{Escape}');
    expect(root.inert).toBe(false);
    root.remove();
  });
});

describe('ConfirmDialog', () => {
  it('runs the action only after the confirm button is pressed', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<ConfirmDialog open title="刪除這筆交易？" message="無法復原" confirmLabel="刪除" onConfirm={onConfirm} onClose={onClose} />);
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '刪除' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
