'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Loader2,
  PlusCircle,
  Printer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import {
  buildTrendSeries,
  formatBDT,
  getPeriodDates,
  type PeriodPreset,
} from '@/lib/format';
import {
  createExpense,
  createManualIncome,
  deleteExpense,
  deleteManualIncome,
  getLedger,
  getTransactionsSummary,
  updateExpense,
  updateManualIncome,
} from '@/lib/transactions';
import {
  EXPENSE_CATEGORIES,
  MANUAL_INCOME_CATEGORIES,
  type LedgerRow,
  type TransactionsSummary,
} from '@/types/fee';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CategoryDonut } from './components/CategoryDonut';
import { PeriodFilter } from './components/PeriodFilter';
import { RecentList } from './components/RecentList';
import { SummaryCards } from './components/SummaryCards';
import {
  TransactionForm,
  type TransactionFormValues,
} from './components/TransactionForm';
import { TransactionList } from './components/TransactionList';
import { TrendChart } from './components/TrendChart';

type ActiveTab = 'overview' | 'in' | 'out';

function IncomeExpenseContent() {
  const t = useTranslations('incomeExpense');
  const searchParams = useSearchParams();
  const { token, school } = useAuth();

  const initialTab = useMemo<ActiveTab>(() => {
    const param = searchParams?.get('tab');
    if (param === 'in' || param === 'out' || param === 'overview') return param;
    return 'overview';
  }, [searchParams]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Period state — defaults to "this_month"
  const [preset, setPreset] = useState<PeriodPreset>('this_month');
  const [from, setFrom] = useState<string>(() => getPeriodDates('this_month').from);
  const [to, setTo] = useState<string>(() => getPeriodDates('this_month').to);

  // Data state
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [summary, setSummary] = useState<TransactionsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dynamic expense categories from school settings
  const [dynamicExpenseCategories, setDynamicExpenseCategories] = useState<string[]>(
    EXPENSE_CATEGORIES as unknown as string[]
  );

  useEffect(() => {
    if (!token) return;
    apiRequest<{
      success: boolean;
      data: { feeCategories: string[]; expenseCategories: string[] };
    }>('/api/settings/categories', { token })
      .then((res) => {
        if (res.success && res.data?.expenseCategories?.length) {
          setDynamicExpenseCategories(res.data.expenseCategories);
        }
      })
      .catch(() => {});
  }, [token]);

  const fetchData = useCallback(
    async (rangeFrom: string, rangeTo: string) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const params = {
          from: rangeFrom || undefined,
          to: rangeTo || undefined,
        };
        const [ledgerRes, summaryRes] = await Promise.all([
          getLedger(params, token),
          getTransactionsSummary(params, token).catch(() => null),
        ]);
        setRows(ledgerRes.data || []);
        if (summaryRes && summaryRes.success) {
          setSummary(summaryRes.data);
        } else {
          setSummary(null);
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to load transactions';
        setError(msg);
        toast.error(msg);
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    if (preset !== 'custom') {
      fetchData(from, to);
    }
  }, [fetchData, from, to, preset]);

  const handleSelectPreset = (nextPreset: PeriodPreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const range = getPeriodDates(nextPreset);
      setFrom(range.from);
      setTo(range.to);
    }
  };

  const handleApplyCustom = () => {
    fetchData(from, to);
  };

  // Filtered subsets for Money In / Money Out tabs
  const incomeRows = useMemo(
    () => rows.filter((r) => r.type === 'income'),
    [rows]
  );
  const expenseRows = useMemo(
    () => rows.filter((r) => r.type === 'expense'),
    [rows]
  );

  const totalIncome =
    summary?.totalIncome ??
    incomeRows.reduce((s, r) => s + r.amount, 0);
  const totalExpense =
    summary?.totalExpense ??
    expenseRows.reduce((s, r) => s + r.amount, 0);
  const netBalance = totalIncome - totalExpense;

  const trendData = useMemo(
    () => buildTrendSeries(rows, from || undefined, to || undefined),
    [rows, from, to]
  );

  const expenseByCategory = useMemo(() => {
    if (summary?.expenseByCategory) return summary.expenseByCategory;
    const map = new Map<string, number>();
    for (const r of expenseRows) {
      const cat = r.category || 'Other';
      map.set(cat, (map.get(cat) || 0) + r.amount);
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [summary, expenseRows]);

  const incomeByCategory = useMemo(() => {
    if (summary?.incomeByCategory) return summary.incomeByCategory;
    const map = new Map<string, number>();
    for (const r of incomeRows) {
      const cat = r.category || 'Other';
      map.set(cat, (map.get(cat) || 0) + r.amount);
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [summary, incomeRows]);

  // ── Unified Add / Edit Form Dialog state ─────────────────────────────────
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [formType, setFormType] = useState<'income' | 'expense'>('expense');
  const [editingRow, setEditingRow] = useState<LedgerRow | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);

  const openCreateIncome = () => {
    setFormMode('create');
    setFormType('income');
    setEditingRow(null);
    setFormOpen(true);
  };

  const openCreateExpense = () => {
    setFormMode('create');
    setFormType('expense');
    setEditingRow(null);
    setFormOpen(true);
  };

  const openEditRow = (row: LedgerRow) => {
    setFormMode('edit');
    setFormType(row.type);
    setEditingRow(row);
    setFormOpen(true);
  };

  const handleFormSubmit = async (
    values: TransactionFormValues,
    keepOpen: boolean
  ) => {
    if (!token) return;
    setFormSubmitting(true);
    try {
      if (formMode === 'create') {
        if (formType === 'income') {
          await createManualIncome(values, token);
          toast.success('Money In added');
        } else {
          await createExpense(values, token);
          toast.success('Money Out added');
        }
      } else if (editingRow) {
        if (formType === 'income') {
          await updateManualIncome(editingRow._id, values, token);
          toast.success('Money In updated');
        } else {
          await updateExpense(editingRow._id, values, token);
          toast.success('Money Out updated');
        }
      }

      if (!keepOpen) {
        setFormOpen(false);
        setEditingRow(null);
      }
      fetchData(from, to);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save transaction');
    } finally {
      setFormSubmitting(false);
    }
  };

  // ── Delete Confirmation ──────────────────────────────────────────────────
  const [pendingDelete, setPendingDelete] = useState<LedgerRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    if (!token || !pendingDelete) return;
    const row = pendingDelete;
    setDeletingId(row._id);
    setPendingDelete(null);
    try {
      if (row.source === 'manual_income') {
        await deleteManualIncome(row._id, token);
        toast.success('Money In deleted');
      } else {
        await deleteExpense(row._id, token);
        toast.success('Money Out deleted');
      }
      fetchData(from, to);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to delete');
    } finally {
      setDeletingId(null);
    }
  };

  // ── Export & Print helpers ───────────────────────────────────────────────
  const [exporting, setExporting] = useState(false);
  const schoolName = school?.name ?? 'School';
  const dateRangeLabel =
    from || to
      ? `${from ? new Date(from).toLocaleDateString() : 'Start'} – ${
          to ? new Date(to).toLocaleDateString() : 'Today'
        }`
      : t('periodAll');

  const buildDocumentHtml = () => {
    const sorted = [...rows].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
    return `
      <h1 style="font-size:20px;font-weight:bold;text-align:center;margin-bottom:4px;">${schoolName}</h1>
      <h2 style="font-size:15px;font-weight:normal;text-align:center;color:#555;margin-bottom:12px;">${t('title')}</h2>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#666;margin-bottom:16px;border-bottom:1px solid #ccc;padding-bottom:10px;">
        <span>Period: ${dateRangeLabel}</span>
        <span>Generated: ${new Date().toLocaleDateString()}</span>
      </div>
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <div style="border:1px solid #ddd;border-radius:6px;padding:8px 14px;flex:1;">
          <div style="font-size:10px;color:#888;margin-bottom:3px;">${t('totalIncome')}</div>
          <div style="font-size:16px;font-weight:bold;color:#16a34a;">${formatBDT(totalIncome)}</div>
        </div>
        <div style="border:1px solid #ddd;border-radius:6px;padding:8px 14px;flex:1;">
          <div style="font-size:10px;color:#888;margin-bottom:3px;">${t('totalExpense')}</div>
          <div style="font-size:16px;font-weight:bold;color:#dc2626;">${formatBDT(totalExpense)}</div>
        </div>
        <div style="border:1px solid #ddd;border-radius:6px;padding:8px 14px;flex:1;">
          <div style="font-size:10px;color:#888;margin-bottom:3px;">${t('netBalance')}</div>
          <div style="font-size:16px;font-weight:bold;color:${netBalance >= 0 ? '#2563eb' : '#ea580c'};">${formatBDT(netBalance)}</div>
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#f5f5f5;">
            <th style="padding:6px 8px;text-align:left;border-bottom:2px solid #ddd;">${t('date')}</th>
            <th style="padding:6px 8px;text-align:left;border-bottom:2px solid #ddd;">${t('ledgerTitle')}</th>
            <th style="padding:6px 8px;text-align:left;border-bottom:2px solid #ddd;">${t('category')}</th>
            <th style="padding:6px 8px;text-align:right;border-bottom:2px solid #ddd;">${t('amountCol')}</th>
          </tr>
        </thead>
        <tbody>
          ${sorted
            .map(
              (r) => `
            <tr style="background:${r.type === 'expense' ? '#fff5f5' : '#fff'};">
              <td style="padding:5px 8px;border-bottom:1px solid #eee;white-space:nowrap;">${new Date(r.date).toLocaleDateString()}</td>
              <td style="padding:5px 8px;border-bottom:1px solid #eee;">${r.title}${
                r.note ? ` <span style="color:#888;font-size:11px;">(${r.note})</span>` : ''
              }</td>
              <td style="padding:5px 8px;border-bottom:1px solid #eee;color:#555;">${r.category}</td>
              <td style="padding:5px 8px;border-bottom:1px solid #eee;text-align:right;font-weight:600;color:${
                r.type === 'income' ? '#16a34a' : '#dc2626'
              };">${formatBDT(r.amount, { sign: r.type === 'income' ? 'in' : 'out' })}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  };

  const handlePrint = () => {
    if (rows.length === 0) {
      toast.error(t('noData'));
      return;
    }
    const win = window.open('', '', 'height=1200,width=900');
    if (!win) {
      toast.error('Popup blocked — allow popups and try again.');
      return;
    }
    win.document.open();
    win.document.write(`<!DOCTYPE html><html><head><title>${t('title')}</title>
      <style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:Arial,sans-serif;padding:32px;color:#111;}</style>
      </head><body>${buildDocumentHtml()}
      <div style="margin-top:20px;text-align:center;font-size:11px;color:#999;">Printed from ${schoolName} Management System</div>
      </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 400);
  };

  const handleExportPdf = async () => {
    if (rows.length === 0) {
      toast.error(t('noDataExport'));
      return;
    }
    setExporting(true);
    const toastId = toast.loading(t('generatingPdf'));
    try {
      const container = document.createElement('div');
      container.style.cssText =
        'position:fixed;top:-9999px;left:-9999px;width:794px;background:#fff;padding:40px;font-family:Arial,sans-serif;font-size:13px;color:#111;';
      container.innerHTML =
        buildDocumentHtml() +
        `<div style="margin-top:20px;text-align:center;font-size:11px;color:#999;">Generated from ${schoolName} Management System · ${new Date().toLocaleString()}</div>`;
      document.body.appendChild(container);

      const html2canvasMod = await import('html2canvas');
      const jspdfMod = await import('jspdf');
      const html2canvas =
        (html2canvasMod as unknown as { default?: typeof html2canvasMod.default })
          .default || (html2canvasMod as unknown as typeof html2canvasMod.default);
      const jsPDFCtor =
        (jspdfMod as unknown as { jsPDF?: typeof jspdfMod.jsPDF; default?: typeof jspdfMod.jsPDF })
          .jsPDF ||
        (jspdfMod as unknown as { default: typeof jspdfMod.jsPDF }).default;

      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      });
      document.body.removeChild(container);

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDFCtor({ unit: 'mm', format: 'a4' });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pdfW) / canvas.width;

      let yOffset = 0;
      let remaining = imgH;
      let firstPage = true;
      while (remaining > 0) {
        if (!firstPage) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, -yOffset, pdfW, imgH);
        yOffset += pdfH;
        remaining -= pdfH;
        firstPage = false;
      }

      const fileSuffix =
        from && to ? `${from}-to-${to}` : from ? `from-${from}` : to ? `to-${to}` : 'all';
      pdf.save(`money-in-out-${fileSuffix}.pdf`);
      toast.success('PDF downloaded!', { id: toastId });
    } catch (e) {
      console.error(e);
      toast.error('Failed to generate PDF.', { id: toastId });
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcel = async () => {
    if (rows.length === 0) {
      toast.error(t('noDataExport'));
      return;
    }
    try {
      const XLSX = await import('xlsx');
      const sheetRows = rows.map((r) => ({
        Date: new Date(r.date).toLocaleDateString(),
        Description: r.title,
        Category: r.category,
        Type: r.type === 'income' ? 'Money In' : 'Money Out',
        Source: r.source === 'fee' ? 'Student Fee' : r.type === 'income' ? 'Other Income' : 'Expense',
        'Amount (BDT)': r.type === 'income' ? r.amount : -r.amount,
        Note: r.note || '',
      }));
      const ws = XLSX.utils.json_to_sheet(sheetRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Transactions');
      const fileSuffix =
        from && to ? `${from}-to-${to}` : from ? `from-${from}` : to ? `to-${to}` : 'all';
      XLSX.writeFile(wb, `money-in-out-${fileSuffix}.xlsx`);
      toast.success('Excel downloaded!');
    } catch (e) {
      console.error(e);
      toast.error('Failed to export Excel.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={exporting}
          >
            <Printer className="mr-1.5 h-4 w-4" />
            {t('print')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={exporting}
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            {t('exportExcel')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            disabled={exporting}
          >
            {exporting ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-1.5 h-4 w-4" />
            )}
            {t('exportPdf')}
          </Button>

          <Button
            variant="outline"
            onClick={openCreateIncome}
            className="border-emerald-300 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
          >
            <PlusCircle className="mr-1.5 h-4 w-4" />
            {t('addIncome')}
          </Button>
          <Button onClick={openCreateExpense}>
            <PlusCircle className="mr-1.5 h-4 w-4" />
            {t('addExpense')}
          </Button>
        </div>
      </div>

      {/* Period Filter Chips */}
      <PeriodFilter
        preset={preset}
        from={from}
        to={to}
        onSelectPreset={handleSelectPreset}
        onChangeFrom={setFrom}
        onChangeTo={setTo}
        onApplyCustom={handleApplyCustom}
      />

      {/* Tabs: Overview · Money In · Money Out */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'overview'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          )}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>{t('tabOverview')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('in')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'in'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          )}
        >
          <TrendingUp className="h-4 w-4" />
          <span>{t('tabMoneyIn')}</span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs',
              activeTab === 'in'
                ? 'bg-white/20 text-white'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
            )}
          >
            {incomeRows.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('out')}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
            activeTab === 'out'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          )}
        >
          <TrendingDown className="h-4 w-4" />
          <span>{t('tabMoneyOut')}</span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs',
              activeTab === 'out'
                ? 'bg-white/20 text-white'
                : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
            )}
          >
            {expenseRows.length}
          </span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <SummaryCards
            totalIncome={totalIncome}
            totalExpense={totalExpense}
            netBalance={netBalance}
            previousPeriod={summary?.previousPeriod}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <TrendChart data={trendData} loading={loading} />
            <CategoryDonut
              expenseByCategory={expenseByCategory}
              incomeByCategory={incomeByCategory}
              loading={loading}
            />
          </div>

          <RecentList
            rows={rows}
            loading={loading}
            onSelectTab={(tab) => setActiveTab(tab)}
            onAddIncome={openCreateIncome}
            onAddExpense={openCreateExpense}
          />
        </div>
      )}

      {activeTab === 'in' && (
        <TransactionList
          type="income"
          rows={incomeRows}
          loading={loading}
          deletingId={deletingId}
          onAdd={openCreateIncome}
          onEdit={openEditRow}
          onDelete={setPendingDelete}
        />
      )}

      {activeTab === 'out' && (
        <TransactionList
          type="expense"
          rows={expenseRows}
          loading={loading}
          deletingId={deletingId}
          onAdd={openCreateExpense}
          onEdit={openEditRow}
          onDelete={setPendingDelete}
        />
      )}

      {/* Add / Edit Transaction Modal */}
      <TransactionForm
        open={formOpen}
        onOpenChange={setFormOpen}
        mode={formMode}
        type={formType}
        categories={
          formType === 'income'
            ? (MANUAL_INCOME_CATEGORIES as unknown as string[])
            : dynamicExpenseCategories
        }
        initialRow={editingRow}
        submitting={formSubmitting}
        onSubmit={handleFormSubmit}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingDelete?.source === 'manual_income'
                ? t('deleteIncome')
                : t('deleteExpense')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('deleteConfirm', {
                type:
                  pendingDelete?.source === 'manual_income'
                    ? t('incomeType')
                    : t('expenseType'),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function IncomeExpensePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <IncomeExpenseContent />
    </Suspense>
  );
}
