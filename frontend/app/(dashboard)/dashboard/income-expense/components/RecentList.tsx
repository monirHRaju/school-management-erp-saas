'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ArrowRight,
  ExternalLink,
  PlusCircle,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatBDT } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LedgerRow } from '@/types/fee';

interface RecentListProps {
  rows: LedgerRow[];
  loading?: boolean;
  onSelectTab: (tab: 'in' | 'out') => void;
  onAddIncome: () => void;
  onAddExpense: () => void;
}

export function RecentList({
  rows,
  loading,
  onSelectTab,
  onAddIncome,
  onAddExpense,
}: RecentListProps) {
  const t = useTranslations('incomeExpense');

  // Sort newest first and take last 5
  const recent = [...rows]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="text-base">{t('recentTransactions')}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSelectTab('in')}
            className="h-8 text-xs text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
          >
            {t('viewAllIn')}
            <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onSelectTab('out')}
            className="h-8 text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400"
          >
            {t('viewAllOut')}
            <ArrowRight className="ml-1 h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-10 text-center">
            <p className="max-w-md text-sm text-muted-foreground">{t('noRecords')}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" size="sm" onClick={onAddIncome}>
                <PlusCircle className="mr-1.5 h-4 w-4 text-emerald-600" />
                {t('addIncome')}
              </Button>
              <Button size="sm" onClick={onAddExpense}>
                <PlusCircle className="mr-1.5 h-4 w-4" />
                {t('addExpense')}
              </Button>
            </div>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {recent.map((row) => {
              const isIncome = row.type === 'income';
              const isFee = row.source === 'fee';
              return (
                <li
                  key={row._id}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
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
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">{row.title}</span>
                        {row.isEdited && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {t('editedBadge')}
                          </span>
                        )}
                        <Badge variant="secondary" className="text-[11px] font-normal">
                          {row.category}
                        </Badge>
                        {isFee && (
                          <Badge
                            variant="outline"
                            className="border-emerald-300 bg-emerald-50 text-[11px] font-normal text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          >
                            {t('feeBadge')}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{new Date(row.date).toLocaleDateString()}</span>
                        {row.note && <span>· {row.note}</span>}
                        {isFee && row.student_id && (
                          <Link
                            href={`/dashboard/fees/student/${row.student_id}`}
                            className="inline-flex items-center gap-0.5 text-primary hover:underline"
                          >
                            <span>{t('viewStudentFee')}</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    className={cn(
                      'shrink-0 text-right text-sm font-semibold tabular-nums',
                      isIncome
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {formatBDT(row.amount, { sign: isIncome ? 'in' : 'out' })}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
