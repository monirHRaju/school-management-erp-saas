'use client';

import { useTranslations } from 'next-intl';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Info,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { formatBDT } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { TransactionsSummary } from '@/types/fee';

interface SummaryCardsProps {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  previousPeriod?: TransactionsSummary['previousPeriod'];
  loading?: boolean;
}

function getDeltaBadge(
  current: number,
  previous: number | undefined,
  invertGood?: boolean
) {
  if (previous === undefined || previous === null) return null;
  if (previous === 0 && current === 0) return null;
  if (previous === 0) {
    return {
      label: '+100%',
      up: true,
      good: !invertGood,
    };
  }
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (pct === 0) return null;
  const up = pct > 0;
  const good = invertGood ? !up : up;
  return {
    label: `${up ? '+' : ''}${pct}%`,
    up,
    good,
  };
}

export function SummaryCards({
  totalIncome,
  totalExpense,
  netBalance,
  previousPeriod,
  loading,
}: SummaryCardsProps) {
  const t = useTranslations('incomeExpense');

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Card key={n}>
              <CardContent className="pt-5">
                <div className="h-20 animate-pulse rounded-lg bg-muted" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="h-10 animate-pulse rounded-lg bg-muted" />
      </div>
    );
  }

  const inDelta = getDeltaBadge(totalIncome, previousPeriod?.totalIncome, false);
  const outDelta = getDeltaBadge(totalExpense, previousPeriod?.totalExpense, true);
  const netDelta = getDeltaBadge(netBalance, previousPeriod?.netBalance, false);

  const isEmpty = totalIncome === 0 && totalExpense === 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Money In */}
        <Card className="border-emerald-200/60 dark:border-emerald-900/40">
          <CardContent className="pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t('totalIncome')}
                  </p>
                  <span
                    title={t('tooltipMoneyIn')}
                    className="cursor-help text-muted-foreground/70 hover:text-foreground"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                  {formatBDT(totalIncome)}
                </p>
                <p className="text-xs text-muted-foreground">{t('moneyInHint')}</p>
              </div>
              <div className="rounded-xl bg-emerald-100 p-2.5 dark:bg-emerald-900/30">
                <TrendingUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            {inDelta && (
              <div className="mt-3 flex items-center gap-1.5 text-xs">
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium',
                    inDelta.good
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  )}
                >
                  {inDelta.up ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {inDelta.label}
                </span>
                <span className="text-muted-foreground">{t('vsPreviousPeriod')}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Money Out */}
        <Card className="border-rose-200/60 dark:border-rose-900/40">
          <CardContent className="pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t('totalExpense')}
                  </p>
                  <span
                    title={t('tooltipMoneyOut')}
                    className="cursor-help text-muted-foreground/70 hover:text-foreground"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="text-2xl font-bold text-rose-600 dark:text-rose-400">
                  {formatBDT(totalExpense)}
                </p>
                <p className="text-xs text-muted-foreground">{t('moneyOutHint')}</p>
              </div>
              <div className="rounded-xl bg-rose-100 p-2.5 dark:bg-rose-900/30">
                <TrendingDown className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              </div>
            </div>
            {outDelta && (
              <div className="mt-3 flex items-center gap-1.5 text-xs">
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium',
                    outDelta.good
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  )}
                >
                  {outDelta.up ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {outDelta.label}
                </span>
                <span className="text-muted-foreground">{t('vsPreviousPeriod')}</span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Money Left */}
        <Card
          className={cn(
            netBalance >= 0
              ? 'border-blue-200/60 dark:border-blue-900/40'
              : 'border-amber-200/60 dark:border-amber-900/40'
          )}
        >
          <CardContent className="pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {t('netBalance')}
                  </p>
                  <span
                    title={t('tooltipMoneyLeft')}
                    className="cursor-help text-muted-foreground/70 hover:text-foreground"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p
                  className={cn(
                    'text-2xl font-bold',
                    netBalance >= 0
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-amber-600 dark:text-amber-400'
                  )}
                >
                  {formatBDT(netBalance)}
                </p>
                <p className="text-xs text-muted-foreground">{t('moneyLeftHint')}</p>
              </div>
              <div
                className={cn(
                  'rounded-xl p-2.5',
                  netBalance >= 0
                    ? 'bg-blue-100 dark:bg-blue-900/30'
                    : 'bg-amber-100 dark:bg-amber-900/30'
                )}
              >
                <Wallet
                  className={cn(
                    'h-5 w-5',
                    netBalance >= 0
                      ? 'text-blue-600 dark:text-blue-400'
                      : 'text-amber-600 dark:text-amber-400'
                  )}
                />
              </div>
            </div>
            {netDelta && (
              <div className="mt-3 flex items-center gap-1.5 text-xs">
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium',
                    netDelta.good
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  )}
                >
                  {netDelta.up ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {netDelta.label}
                </span>
                <span className="text-muted-foreground">{t('vsPreviousPeriod')}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Plain-language takeaway banner */}
      <div
        className={cn(
          'flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm',
          isEmpty
            ? 'border-border bg-muted/40 text-muted-foreground'
            : netBalance > 0
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
            : netBalance < 0
            ? 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
            : 'border-blue-200 bg-blue-50/70 text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200'
        )}
      >
        {isEmpty ? (
          <Info className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : netBalance > 0 ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : netBalance < 0 ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        ) : (
          <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        )}
        <span>
          {isEmpty
            ? t('statusEmpty')
            : netBalance > 0
            ? t('statusSurplus', { amount: formatBDT(netBalance) })
            : netBalance < 0
            ? t('statusDeficit', { amount: formatBDT(Math.abs(netBalance)) })
            : t('statusBreakEven')}
        </span>
      </div>
    </div>
  );
}
