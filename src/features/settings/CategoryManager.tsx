import { Check, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, IconButton } from '../../components/ui/Button';
import { ctl, Field, SelectInput, TextInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { CATEGORY_ICON_CHOICES, CATEGORY_ICON_LABELS, CATEGORY_ICONS } from '../../components/ui/icons';
import { Card, CategoryIcon } from '../../components/ui/misc';
import { OTHER_EXPENSE_ID, OTHER_INCOME_ID } from '../../data/defaults';
import type { Category, CategoryKind } from '../../domain/types';
import { categoryColorVar } from '../../hooks/theme';
import { addCategory, deleteCategory, updateCategory } from '../../store/actions';
import { useAppData } from '../../store/store';
import { toast } from '../../store/ui';
import styles from './settings.module.css';

const COLOR_NAMES = ['湖藍', '琥珀', '青綠', '紫羅蘭', '橘紅', '靛藍', '松綠', '玫瑰', '薰衣草', '中性灰'];
const SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, -1];

type Target = { mode: 'create'; kind: CategoryKind } | { mode: 'edit'; category: Category };

export function CategoryManager() {
  const categories = useAppData((d) => d.categories);
  const transactions = useAppData((d) => d.transactions);
  const budgets = useAppData((d) => d.budgets);
  const [target, setTarget] = useState<Target | null>(null);
  const [session, setSession] = useState(0);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of transactions) if (t.categoryId) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + 1);
    return m;
  }, [transactions]);

  const open = (t: Target) => {
    setSession((n) => n + 1);
    setTarget(t);
  };

  const group = (kind: CategoryKind) => (
    <>
      <div className={styles.groupTitle}>{kind === 'expense' ? '支出分類' : '收入分類'}</div>
      <ul className={styles.list}>
        {categories
          .filter((c) => c.kind === kind)
          .map((c) => (
            <li key={c.id} className={styles.row}>
              <CategoryIcon icon={c.icon} colorSlot={c.colorSlot} size={30} soft />
              <div className={styles.rowMain}>
                <span className={styles.rowName}>
                  <span>{c.name}</span>
                  {c.isSystem && <Lock size={12} aria-label="系統分類" />}
                </span>
                <span className={styles.rowMeta}>
                  {usage.get(c.id) ?? 0} 筆交易
                  {budgets.some((b) => b.categoryId === c.id) && '・有預算'}
                </span>
              </div>
              <div className={styles.rowActions}>
                <IconButton size="sm" label={`編輯分類「${c.name}」`} onClick={() => open({ mode: 'edit', category: c })}>
                  <Pencil size={15} aria-hidden="true" />
                </IconButton>
                <IconButton
                  size="sm"
                  tone="danger"
                  label={c.isSystem ? `「${c.name}」是系統分類，無法刪除` : `刪除分類「${c.name}」`}
                  disabled={c.isSystem}
                  onClick={() => setToDelete(c)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </IconButton>
              </div>
            </li>
          ))}
      </ul>
    </>
  );

  return (
    <Card
      title="分類管理"
      subtitle="刪除分類時，相關交易會移到你指定的分類，不會遺失。"
      id="categories"
      flush
      actions={
        <div className={styles.actionsRow}>
          <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => open({ mode: 'create', kind: 'expense' })}>
            支出分類
          </Button>
          <Button size="sm" icon={<Plus size={14} aria-hidden="true" />} onClick={() => open({ mode: 'create', kind: 'income' })}>
            收入分類
          </Button>
        </div>
      }
    >
      {group('expense')}
      {group('income')}
      <CategoryDialog key={session} target={target} onClose={() => setTarget(null)} />
      <DeleteCategoryDialog category={toDelete} usage={toDelete ? (usage.get(toDelete.id) ?? 0) : 0} onClose={() => setToDelete(null)} />
    </Card>
  );
}

function CategoryDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const [frozen] = useState(target);
  const t = target ?? frozen;
  const editing = t?.mode === 'edit' ? t.category : null;
  const kind: CategoryKind = editing ? editing.kind : t?.mode === 'create' ? t.kind : 'expense';
  const [name, setName] = useState(editing?.name ?? '');
  const [slot, setSlot] = useState(editing?.colorSlot ?? 0);
  const [icon, setIcon] = useState(editing?.icon ?? (kind === 'income' ? 'Coins' : 'Shapes'));
  const [error, setError] = useState<string | undefined>();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('請輸入分類名稱');
    if (name.trim().length > 20) return setError('名稱最多 20 個字');
    const r = editing ? updateCategory(editing.id, { name, colorSlot: slot, icon }) : addCategory({ name, kind, colorSlot: slot, icon });
    if (!r.ok) return setError(r.error);
    toast.success(editing ? `已更新分類「${name.trim()}」` : `已新增分類「${name.trim()}」`);
    onClose();
  };

  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      title={editing ? '編輯分類' : kind === 'income' ? '新增收入分類' : '新增支出分類'}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" type="submit" form="category-form">
            儲存
          </Button>
        </>
      }
    >
      <form id="category-form" className={styles.formStack} onSubmit={submit} noValidate>
        <Field label="名稱" error={error}>
          {(p) => (
            <TextInput
              {...ctl(p)}
              value={name}
              maxLength={20}
              onChange={(e) => {
                setName(e.target.value);
                setError(undefined);
              }}
              data-autofocus
            />
          )}
        </Field>
        <div>
          <span className={styles.fieldLabel} id="cat-color-label">
            顏色
          </span>
          <div className={styles.swatches} role="radiogroup" aria-labelledby="cat-color-label">
            {SLOTS.map((s, i) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={slot === s}
                aria-label={COLOR_NAMES[i]} title={COLOR_NAMES[i]}
                className={styles.swatch}
                style={{ background: categoryColorVar(s) }}
                onClick={() => setSlot(s)}
              >
                {slot === s && <Check size={16} strokeWidth={3} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <p className={styles.settingHint}>目前選用{COLOR_NAMES[SLOTS.indexOf(slot)]}。環圖也會用符號對應分類清單。</p>
        </div>
        <div>
          <span className={styles.fieldLabel} id="cat-icon-label">
            圖示
          </span>
          <div className={styles.icons} role="radiogroup" aria-labelledby="cat-icon-label">
            {CATEGORY_ICON_CHOICES.map((key) => {
              const Icon = CATEGORY_ICONS[key]!;
              return (
                <button key={key} type="button" role="radio" aria-checked={icon === key} aria-label={CATEGORY_ICON_LABELS[key] ?? key} title={CATEGORY_ICON_LABELS[key] ?? key} className={styles.iconChoice} onClick={() => setIcon(key)}>
                  <Icon size={18} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </Modal>
  );
}

function DeleteCategoryDialog({ category, usage, onClose }: { category: Category | null; usage: number; onClose: () => void }) {
  const categories = useAppData((d) => d.categories);
  const [shown, setShown] = useState(category);
  if (category && category !== shown) setShown(category);
  const c = shown;
  const fallback = c?.kind === 'income' ? OTHER_INCOME_ID : OTHER_EXPENSE_ID;
  const [target, setTarget] = useState<string>('');
  const options = categories.filter((x) => c && x.kind === c.kind && x.id !== c.id);
  const reassign = target || fallback;

  return (
    <Modal
      open={category !== null}
      onClose={() => {
        onClose();
        setTarget('');
      }}
      title={`刪除分類「${c?.name ?? ''}」？`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} data-autofocus>
            取消
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (!c) return;
              const r = deleteCategory(c.id, reassign);
              if (!r.ok) return toast.error(r.error);
              toast.success(`已刪除分類「${c.name}」${r.moved ? `，${r.moved} 筆交易已移至「${categories.find((x) => x.id === reassign)?.name}」` : ''}`);
              onClose();
              setTarget('');
            }}
          >
            刪除分類
          </Button>
        </>
      }
    >
      <div className={styles.formStack}>
        <p>
          {usage > 0 ? `有 ${usage} 筆交易使用這個分類，刪除後會移到下面選擇的分類。` : '沒有交易使用這個分類。'}
          此分類的預算也會一併刪除。
        </p>
        {usage > 0 && (
          <Field label="將交易移到">
            {(p) => (
              <SelectInput {...ctl(p)} value={reassign} onChange={(e) => setTarget(e.target.value)}>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </SelectInput>
            )}
          </Field>
        )}
      </div>
    </Modal>
  );
}
