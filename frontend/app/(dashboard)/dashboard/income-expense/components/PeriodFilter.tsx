'use client';

import { useTranslations } from 'next-intl';
import { Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { PeriodPreset } from '@/lib/format';

interface PeriodFilterProps {
  preset: PeriodPreset;
  from: string;
  to: string;
  onSelectPreset: (preset: PeriodPreset) => void;
  onChangeFrom: (val: string) => void;
  onChangeTo: (val: string) => void;
  onApplyCustom: () => void;
}

const PRESETS: { id: PeriodPreset; labelKey: string }[] = [
  { id: 'today', labelKey: 'periodToday' },
  { id: 'this_week', labelKey: 'periodThisWeek' },
  { id: 'this_month', labelKey: 'periodThisMonth' },
  { id: 'last_month', labelKey: 'periodLastMonth' },
  { id: 'this_year', labelKey: 'periodThisYear' },
  { id: 'all', labelKey: 'periodAll' },
  { id: 'custom', labelKey: 'periodCustom' },
];

export function PeriodFilter({
  preset,
  from,
  to,
  onSelectPreset,
  onChangeFrom,
  onChangeTo,
  onApplyCustom,
}: PeriodFilterProps) {
  const t = useTranslations('incomeExpense');

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3.5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Calendar className="h-3.5 w-3.5" />
          <span>{t('date')}:</span>
        </div>
        {PRESETS.map((item) => {
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPreset(item.id)}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 border-t pt-3">
          <div className="space-y-1">
            <Label htmlFor="period-from" className="text-xs">
              {t('fromDate')}
            </Label>
            <Input
              id="period-from"
              type="date"
              value={from}
              onChange={(e) => onChangeFrom(e.target.value)}
              className="h-9 w-40 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="period-to" className="text-xs">
              {t('toDate')}
            </Label>
            <Input
              id="period-to"
              type="date"
              value={to}
              onChange={(e) => onChangeTo(e.target.value)}
              className="h-9 w-40 text-xs"
            />
          </div>
          <Button size="sm" variant="secondary" onClick={onApplyCustom} className="h-9">
            {t('apply')}
          </Button>
          {(from || to) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onSelectPreset('all')}
              className="h-9"
            >
              {t('clear')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
