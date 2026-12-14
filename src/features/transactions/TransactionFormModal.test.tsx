import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { emptyAppData } from '../../data/defaults';
import { formatMoney } from '../../domain/money';
import { DATA_KEY } from '../../services/storage';
import { store } from '../../store/store';
import { ui } from '../../store/ui';
import { TransactionFormModal } from './TransactionFormModal';

document.documentElement.dataset.motion = 'reduce';

function openCreate() {
  render(<TransactionFormModal />);
  act(() => ui.openTransactionForm({ mode: 'create' }));
  return screen.getByRole('dialog', { name: '新增交易' });
}

describe('TransactionFormModal', () => {
  beforeEach(() => {
    act(() => {
      ui.closeTransactionForm();
      store.replace(emptyAppData());
    });
  });

  it('focuses the name field when opened', () => {
    openCreate();
    expect(screen.getByLabelText('名稱')).toHaveFocus();
  });

  it('shows field errors, marks fields invalid and saves nothing when input is invalid', async () => {
    const user = userEvent.setup();
    const dialog = openCreate();
    await user.type(screen.getByLabelText('金額'), 'abc');
    await user.click(within(dialog).getByRole('button', { name: '新增' }));
    expect(screen.getByText('請輸入交易名稱')).toBeInTheDocument();
    expect(screen.getByLabelText('名稱')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('金額')).toHaveAttribute('aria-invalid', 'true');
    expect(store.getData().transactions).toHaveLength(0);
  });

  it('rejects a zero amount', async () => {
    const user = userEvent.setup();
    const dialog = openCreate();
    await user.type(screen.getByLabelText('名稱'), '午餐');
    await user.type(screen.getByLabelText('金額'), '0');
    await user.click(within(dialog).getByRole('button', { name: '新增' }));
    expect(screen.getByText('金額必須大於零')).toBeInTheDocument();
    expect(store.getData().transactions).toHaveLength(0);
  });

  it('saves a valid expense to the store and to localStorage', async () => {
    const user = userEvent.setup();
    const dialog = openCreate();
    await user.type(screen.getByLabelText('名稱'), '午餐');
    await user.type(screen.getByLabelText('金額'), '1,250');
    await user.click(within(dialog).getByRole('button', { name: '新增' }));
    const [saved] = store.getData().transactions;
    expect(saved).toMatchObject({ title: '午餐', type: 'expense', isDemo: false });
    expect(formatMoney(saved!.amount, store.getData().settings.currency)).toBe('$1,250');
    expect(saved!.categoryId).toBeTruthy();
    expect(localStorage.getItem(DATA_KEY)).toContain('午餐');
  });

  it('a transfer has no category, requires a destination and never offers the source account', async () => {
    const user = userEvent.setup();
    const dialog = openCreate();
    await user.click(within(dialog).getByRole('radio', { name: '轉帳' }));
    expect(within(dialog).queryByLabelText('分類')).not.toBeInTheDocument();
    const from = within(dialog).getByLabelText('轉出帳戶') as HTMLSelectElement;
    const to = within(dialog).getByLabelText('轉入帳戶') as HTMLSelectElement;
    expect([...to.options].map((o) => o.value)).not.toContain(from.value);
    await user.type(screen.getByLabelText('名稱'), '繳卡費');
    await user.type(screen.getByLabelText('金額'), '3000');
    await user.selectOptions(to, '');
    await user.click(within(dialog).getByRole('button', { name: '新增' }));
    expect(screen.getByText('請選擇轉入帳戶')).toBeInTheDocument();
    expect(store.getData().transactions).toHaveLength(0);

    await user.selectOptions(to, [...to.options].find((o) => o.value)!.value);
    await user.click(within(dialog).getByRole('button', { name: '新增' }));
    const [saved] = store.getData().transactions;
    expect(saved).toMatchObject({ type: 'transfer', categoryId: null });
    expect(saved!.toAccountId).not.toBe(saved!.accountId);
  });
});
