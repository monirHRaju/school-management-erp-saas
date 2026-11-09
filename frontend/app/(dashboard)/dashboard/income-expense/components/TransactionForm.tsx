'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Coffee,
  Gift,
  Home,
  Lightbulb,
  Loader2,
  Megaphone,
  Package,
  PartyPopper,
  Printer,
  ShoppingBag,
  Tag,
  TrendingDown,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { LedgerRow } from '@/types/fee';

export interface TransactionFormValues {
  date: string;
  title: string;
  category: string;
  amount: number;
  note: string;
}

interface TransactionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  type: 'income' | 'expense';
  categories: string[];
  initialRow?: LedgerRow | null;
  submitting: boolean;
  onSubmit: (values: TransactionFormValues, keepOpen: boolean) => Promise<void>;
}

const todayStr = () => new Date().toISOString().split('T')[0];

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'Teachers Salary': Users,
  Rents: Home,
  Hospitality: Coffee,
  Printing: Printer,
  Stationary: BookOpen,
  Furniture: Package,
  Repair: Wrench,
  Entertainment: PartyPopper,
  Advertisement: Megaphone,
  'Selling Assets': ShoppingBag,
  'Receive Donation': Gift,
  Other: Tag,
};

const CATEGORY_HINT_KEYS: Record<string, string> = {
  'Teachers Salary': 'catHintTeachersSalary',
  Rents: 'catHintRents',
  Hospitality: 'catHintHospitality',
  Printing: 'catHintPrinting',
  Stationary: 'catHintStationary',
  Furniture: 'catHintFurniture',
  Repair: 'catHintRepair',
  Entertainment: 'catHintEntertainment',
  Advertisement: 'catHintAdvertisement',
  'Selling Assets': 'catHintSellingAssets',
  'Receive Donation': 'catHintReceiveDonation',
  Other: 'catHintOther',
};

const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

export function TransactionForm({
  open,
  onOpenChange,
  mode,
  type,
  categories,
  initialRow,
  submitting,
  onSubmit,
}: TransactionFormProps) {
  const t = useTranslations('incomeExpense');
  const isIncome = type === 'income';

  const defaultCategory = categories[0] || 'Other';

  const [date, setDate] = useState(todayStr());
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(defaultCategory);
  const [amount, setAmount] = useState<string>('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{
    amount?: string;
    title?: string;
    date?: string;
  }>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (mode === 'edit' && initialRow) {
      const rowDate = initialRow.date
        ? new Date(initialRow.date).toISOString().split('T')[0]
        : todayStr();
      setDate(rowDate);
      setTitle(initialRow.title || '');
      setCategory(initialRow.category || defaultCategory);
      setAmount(String(initialRow.amount || ''));
      setNote(initialRow.note || '');
    } else {
      setDate(todayStr());
      setTitle('');
      setCategory(categories[0] || 'Other');
      setAmount('');
      setNote('');
    }
  }, [open, mode, initialRow, categories, defaultCategory]);

  const allCategories =
    category && !categories.includes(category)
      ? [category, ...categories]
      : categories;

  const primaryCategories = allCategories.slice(0, 8);
  const extraCategories = allCategories.slice(8);

  const hintKey = CATEGORY_HINT_KEYS[category] || 'catHintOther';

  const validate = () => {
    const nextErrors: { amount?: string; title?: string; date?: string } = {};
    const numAmount = Number(amount);
    if (!amount || isNaN(numAmount) || numAmount <= 0) {
      nextErrors.amount = t('errAmountRequired');
    }
    if (!title.trim()) {
      nextErrors.title = t('errTitleRequired');
    }
    if (!date) {
      nextErrors.date = t('errDateRequired');
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async (keepOpen: boolean) => {
    if (!validate()) return;

    const numAmount = Number(amount);
    await onSubmit(
      {
        date,
        title: title.trim(),
        category: category || 'Other',
        amount: numAmount,
        note: note.trim(),
      },
      keepOpen
    );

    if (keepOpen) {
      setTitle('');
      setAmount('');
      setNote('');
      setErrors({});
    }
  };

  const handleQuickAddAmount = (delta: number) => {
    const current = Number(amount) || 0;
    setAmount(String(current + delta));
    if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
  };

  const dialogTitle =
    mode === 'edit'
      ? isIncome
        ? t('editIncome')
        : t('editExpense')
      : isIncome
      ? t('addIncome')
      : t('addExpense');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            <span
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-full',
                isIncome
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
              )}
            >
              {isIncome ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
            </span>
            <span>{dialogTitle}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Amount & Date row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tx-amount">{t('amount')} *</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base font-bold text-muted-foreground">
                  ৳
                </span>
                <Input
                  id="tx-amount"
                  type="number"
                  min={1}
                  placeholder="0"
                  autoFocus
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (errors.amount) {
                      setErrors((prev) => ({ ...prev, amount: undefined }));
                    }
                  }}
                  className={cn(
                    'pl-8 text-base font-semibold',
                    errors.amount && 'border-destructive focus-visible:ring-destructive'
                  )}
                />
              </div>
              {errors.amount && (
                <p className="text-xs text-destructive">{errors.amount}</p>
              )}
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <span className="mr-1 text-[11px] text-muted-foreground">
                  {t('quickAmounts')}:
                </span>
                {QUICK_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleQuickAddAmount(val)}
                    className="rounded border bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    +৳{val.toLocaleString('en-BD')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-date">{t('date')} *</Label>
              <Input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (errors.date) {
                    setErrors((prev) => ({ ...prev, date: undefined }));
                  }
                }}
                className={cn(
                  errors.date && 'border-destructive focus-visible:ring-destructive'
                )}
              />
              {errors.date && (
                <p className="text-xs text-destructive">{errors.date}</p>
              )}
            </div>
          </div>

          {/* What was it for */}
          <div className="space-y-1.5">
            <Label htmlFor="tx-title">{t('title2')} *</Label>
            <Input
              id="tx-title"
              type="text"
              placeholder={isIncome ? t('titlePlaceholder') : t('expensePlaceholder')}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) {
                  setErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              className={cn(
                errors.title && 'border-destructive focus-visible:ring-destructive'
              )}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title}</p>
            )}
          </div>

          {/* Category icon chips + optional "More" dropdown + Hint box */}
          <div className="space-y-2">
            <Label>{t('category')}</Label>
            <div className="flex flex-wrap items-center gap-1.5">
              {primaryCategories.map((cat) => {
                const selected = category === cat;
                const Icon = CATEGORY_ICONS[cat] || Tag;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      selected
                        ? isIncome
                          ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                          : 'border-rose-600 bg-rose-600 text-white shadow-sm'
                        : 'border-input bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{cat}</span>
                  </button>
                );
              })}

              {extraCategories.length > 0 && (
                <select
                  value={extraCategories.includes(category) ? category : ''}
                  onChange={(e) => {
                    if (e.target.value) setCategory(e.target.value);
                  }}
                  className={cn(
                    'h-8 rounded-full border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    extraCategories.includes(category)
                      ? isIncome
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-rose-600 bg-rose-600 text-white'
                      : 'border-input bg-background text-muted-foreground'
                  )}
                >
                  <option value="" disabled>
                    {t('moreCategories')} ({extraCategories.length})
                  </option>
                  {extraCategories.map((cat) => (
                    <option
                      key={cat}
                      value={cat}
                      className="bg-background text-foreground"
                    >
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Category hint examples */}
            <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                <strong className="font-medium text-foreground">
                  {category} — {t('categoryExamplesLabel')}
                </strong>{' '}
                {t(hintKey)}
              </span>
            </div>
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <Label htmlFor="tx-note">{t('noteLabel')}</Label>
            <Input
              id="tx-note"
              type="text"
              placeholder={t('additionalDetails')}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {t('cancel')}
          </Button>
          {mode === 'create' && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleSave(true)}
              disabled={submitting}
            >
              {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {t('saveAndAddAnother')}
            </Button>
          )}
          <Button
            type="button"
            onClick={() => handleSave(false)}
            disabled={submitting}
            className={
              isIncome ? 'bg-emerald-600 text-white hover:bg-emerald-700' : ''
            }
          >
            {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {mode === 'edit' ? t('saveChanges') : dialogTitle}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
