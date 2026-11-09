'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, TrendingDown, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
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

  useEffect(() => {
    if (!open) return;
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

  const handleSave = async (keepOpen: boolean) => {
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }
    if (!title.trim()) {
      toast.error('Description is required');
      return;
    }
    if (!date) {
      toast.error('Date is required');
      return;
    }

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
    }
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
          <DialogTitle className="flex items-center gap-2">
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
              <Label htmlFor="tx-amount">{t('amount')}</Label>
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
                  onChange={(e) => setAmount(e.target.value)}
                  className="pl-8 text-base font-semibold"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-date">{t('date')}</Label>
              <Input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          {/* What was it for */}
          <div className="space-y-1.5">
            <Label htmlFor="tx-title">{t('title2')}</Label>
            <Input
              id="tx-title"
              type="text"
              placeholder={isIncome ? t('titlePlaceholder') : t('expensePlaceholder')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {/* Category chips */}
          <div className="space-y-2">
            <Label>{t('category')}</Label>
            <div className="flex flex-wrap gap-1.5">
              {allCategories.map((cat) => {
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      selected
                        ? isIncome
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-rose-600 bg-rose-600 text-white'
                        : 'border-input bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    {cat}
                  </button>
                );
              })}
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
              isIncome
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : ''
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
