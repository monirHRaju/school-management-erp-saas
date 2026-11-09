'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  ExternalLink,
  Loader2,
  Pencil,
  PlusCircle,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatBDT } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LedgerRow } from '@/types/fee';

interface TransactionListProps {
  type: 'income' | 'expense';
  rows: LedgerRow[];
  loading?: boolean;
  deletingId: string | null;
  onAdd: () => void;
  onEdit: (row: LedgerRow) => void;
  onDelete: (row: LedgerRow) => void;
}

const PAGE_SIZE = 20;

export function TransactionList({
  type,
  rows,
  loading,
  deletingId,
  onAdd,
  onEdit,
  onDelete,
}: TransactionListProps) {
  const t = useTranslations('incomeExpense');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'fee' | 'manual_income'>('all');
  const [page, setPage] = useState(1);

  const isIncome = type === 'income';

  // Extract distinct categories from current rows
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.category) set.add(r.category);
    }
    return Array.from(set).sort();
  }, [rows]);

  // Filter rows and sort newest first
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;
        if (isIncome && sourceFilter !== 'all' && r.source !== sourceFilter) return false;
        if (q) {
          const hay = `${r.title} ${r.category} ${r.note || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [rows, search, selectedCategory, isIncome, sourceFilter]);

  const filteredTotal = useMemo(
    () => filteredRows.reduce((s, r) => s + r.amount, 0),
    [filteredRows]
  );

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <Card>
      <CardHeader className="space-y-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'rounded-lg p-2',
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
            <div>
              <CardTitle className="text-base">
                {isIncome ? t('tabMoneyIn') : t('tabMoneyOut')}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {filteredRows.length} ·{' '}
                <span
                  className={cn(
                    'font-semibold',
                    isIncome
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {formatBDT(filteredTotal)}
                </span>
              </p>
            </div>
          </div>

          <Button
            size="sm"
            variant={isIncome ? 'outline' : 'default'}
            onClick={onAdd}
            className={
              isIncome
                ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                : ''
            }
          >
            <PlusCircle className="mr-1.5 h-4 w-4" />
            {isIncome ? t('addIncome') : t('addExpense')}
          </Button>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 pl-9 text-sm"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">{t('allCategories')}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {isIncome && (
            <div className="inline-flex rounded-lg border bg-muted/50 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: t('sourceAll') },
                  { id: 'fee', label: t('sourceFee') },
                  { id: 'manual_income', label: t('sourceManual') },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSourceFilter(item.id);
                    setPage(1);
                  }}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    sourceFilter === item.id
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="space-y-2.5 py-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-12 px-4 text-center">
            <div
              className={cn(
                'rounded-full p-3',
                isIncome
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                  : 'bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
              )}
            >
              {isIncome ? (
                <TrendingUp className="h-6 w-6" />
              ) : (
                <TrendingDown className="h-6 w-6" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold">
                {isIncome ? t('emptyMoneyInTitle') : t('emptyMoneyOutTitle')}
              </p>
              <p className="max-w-md text-xs text-muted-foreground">
                {isIncome ? t('emptyMoneyInDesc') : t('emptyMoneyOutDesc')}
              </p>
            </div>
            <Button size="sm" onClick={onAdd} className="mt-1">
              <PlusCircle className="mr-1.5 h-4 w-4" />
              {isIncome ? t('addIncome') : t('addExpense')}
            </Button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-lg border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">{t('date')}</TableHead>
                    <TableHead>{t('ledgerTitle')}</TableHead>
                    <TableHead className="w-48">{t('category')}</TableHead>
                    <TableHead className="w-40 text-right">{t('amountCol')}</TableHead>
                    <TableHead className="w-28 text-right">{t('actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedRows.map((row) => {
                    const isFee = row.source === 'fee';
                    const canEditOrDelete =
                      row.source === 'expense' || row.source === 'manual_income';

                    return (
                      <TableRow key={row._id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {new Date(row.date).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium">{row.title}</span>
                            {row.isEdited && (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                {t('editedBadge')}
                              </span>
                            )}
                          </div>
                          {row.note && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {row.note}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary" className="font-normal">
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
                        </TableCell>
                        <TableCell
                          className={cn(
                            'text-right font-semibold tabular-nums',
                            isIncome
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {formatBDT(row.amount, { sign: isIncome ? 'in' : 'out' })}
                        </TableCell>
                        <TableCell className="text-right">
                          {canEditOrDelete ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => onEdit(row)}
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                title={t('edit')}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => onDelete(row)}
                                disabled={deletingId === row._id}
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                                title={t('delete')}
                              >
                                {deletingId === row._id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
                          ) : isFee && row.student_id ? (
                            <Link
                              href={`/dashboard/fees/student/${row.student_id}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              <span>{t('viewStudentFee')}</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Card List */}
            <div className="space-y-2.5 md:hidden">
              {pagedRows.map((row) => {
                const isFee = row.source === 'fee';
                const canEditOrDelete =
                  row.source === 'expense' || row.source === 'manual_income';

                return (
                  <div
                    key={row._id}
                    className="rounded-xl border bg-card p-3.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-medium leading-snug">{row.title}</p>
                          {row.isEdited && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {t('editedBadge')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {new Date(row.date).toLocaleDateString()}
                          {row.note ? ` · ${row.note}` : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 text-sm font-bold tabular-nums',
                          isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {formatBDT(row.amount, { sign: isIncome ? 'in' : 'out' })}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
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

                      {canEditOrDelete ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onEdit(row)}
                            className="h-7 px-2 text-xs"
                          >
                            <Pencil className="mr-1 h-3 w-3" />
                            {t('edit')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onDelete(row)}
                            disabled={deletingId === row._id}
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          >
                            {deletingId === row._id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="mr-1 h-3 w-3" />
                            )}
                            {t('delete')}
                          </Button>
                        </div>
                      ) : isFee && row.student_id ? (
                        <Link
                          href={`/dashboard/fees/student/${row.student_id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <span>{t('viewStudentFee')}</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            <Pagination
              page={safePage}
              totalPages={totalPages}
              total={filteredRows.length}
              limit={PAGE_SIZE}
              onPageChange={setPage}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
