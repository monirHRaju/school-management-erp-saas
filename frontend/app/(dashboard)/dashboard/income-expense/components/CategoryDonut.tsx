'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { HelpCircle } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatBDT } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CategoryTotal } from '@/types/fee';

interface CategoryDonutProps {
  expenseByCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
  loading?: boolean;
}

const EXPENSE_COLORS = [
  '#f43f5e',
  '#f97316',
  '#eab308',
  '#8b5cf6',
  '#06b6d4',
  '#ec4899',
  '#64748b',
];

const INCOME_COLORS = [
  '#10b981',
  '#3b82f6',
  '#14b8a6',
  '#6366f1',
  '#84cc16',
  '#f59e0b',
  '#64748b',
];

export function CategoryDonut({
  expenseByCategory,
  incomeByCategory,
  loading,
}: CategoryDonutProps) {
  const t = useTranslations('incomeExpense');
  const [mode, setMode] = useState<'expense' | 'income'>('expense');

  const rawItems = mode === 'expense' ? expenseByCategory : incomeByCategory;
  const palette = mode === 'expense' ? EXPENSE_COLORS : INCOME_COLORS;

  // Group top 5 + Other if more than 6
  const topItems =
    rawItems.length <= 6
      ? rawItems
      : [
          ...rawItems.slice(0, 5),
          {
            category: 'Other',
            amount: rawItems.slice(5).reduce((s, r) => s + r.amount, 0),
          },
        ];

  const total = topItems.reduce((s, r) => s + r.amount, 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <CardTitle className="text-base">
              {mode === 'expense' ? t('categoryChartTitle') : t('categoryChartIncomeTitle')}
            </CardTitle>
            <span
              title={t('tooltipCategoryChart')}
              className="cursor-help text-muted-foreground/70 hover:text-foreground"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('expense')}
              className={cn(
                'rounded-md px-2 py-1 font-medium transition-colors',
                mode === 'expense'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('tabMoneyOut')}
            </button>
            <button
              type="button"
              onClick={() => setMode('income')}
              className={cn(
                'rounded-md px-2 py-1 font-medium transition-colors',
                mode === 'income'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {t('tabMoneyIn')}
            </button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-64 animate-pulse rounded-lg bg-muted" />
        ) : topItems.length === 0 || total === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            {t('noChartData')}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={topItems}
                    cx="50%"
                    cy="50%"
                    innerRadius="55%"
                    outerRadius="82%"
                    dataKey="amount"
                    nameKey="category"
                    strokeWidth={2}
                    stroke="transparent"
                  >
                    {topItems.map((_, idx) => (
                      <Cell key={idx} fill={palette[idx % palette.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatBDT(Number(val) || 0),
                      String(name || ''),
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <ul className="space-y-1.5 text-xs">
              {topItems.map((item, idx) => {
                const pct = total > 0 ? Math.round((item.amount / total) * 100) : 0;
                return (
                  <li
                    key={item.category}
                    className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 hover:bg-muted/50"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: palette[idx % palette.length] }}
                      />
                      <span className="truncate font-medium">{item.category}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold tabular-nums">
                        {formatBDT(item.amount)}
                      </span>
                      <span className="w-9 text-right text-muted-foreground tabular-nums">
                        {pct}%
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
