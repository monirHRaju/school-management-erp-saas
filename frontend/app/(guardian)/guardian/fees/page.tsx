'use client';

import { Suspense, useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, CreditCard, Lock, Printer, X, XCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/context/AuthContext';
import { useGuardianChild } from '@/context/GuardianChildContext';
import { apiRequest } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { openInvoiceWindow } from '@/lib/invoice';

interface Fee {
  _id: string;
  student_id: string;
  category: string;
  month?: string;
  description?: string;
  total_fee: number;
  paid_amount: number;
  due_amount: number;
  status: string;
}

interface PaymentItem {
  _id: string;
  amount: number;
  discount?: number;
  note?: string;
  payment_date: string;
  fee?: { _id: string; category: string; month?: string; total_fee: number; description?: string } | null;
  student?: { _id: string; name: string; class?: string; section?: string; rollNo?: string } | null;
}

interface PaymentRequestItem {
  _id: string;
  amount: number;
  paymentMethod: string;
  transactionId: string;
  senderPhone?: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  createdAt: string;
  student_id?: { _id: string; name: string; class?: string };
  fee_id?: { _id: string; category?: string; month?: string };
}

interface InvoicePayload {
  payment: { _id: string; amount: number; discount?: number; note?: string; payment_date: string; created_by?: { name?: string } };
  fee: { category: string; month?: string; total_fee: number; paid_amount?: number; due_amount?: number; description?: string; fee_type?: string };
  student: { name: string; class?: string; section?: string; rollNo?: string; fatherName?: string; guardianName?: string; guardianPhone?: string };
  school: { name?: string; nameBn?: string; address?: string; contact?: string; logoUrl?: string };
}

function GuardianFeesContent() {
  const t = useTranslations('guardian');
  const { entitlements } = useAuth();
  const { childrenList: children, selectedChildId: selectedChild, setSelectedChildId: setSelectedChild, loadingChildren: loading } = useGuardianChild();
  const searchParams = useSearchParams();
  const initialStudentId = searchParams.get('studentId') || '';
  const payFeeId = searchParams.get('pay') || '';

  const [fees, setFees] = useState<Fee[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestItem[]>([]);
  const [printingId, setPrintingId] = useState<string | null>(null);

  // Payment submission modal
  const [payModalFee, setPayModalFee] = useState<Fee | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bkash');
  const [payTrxId, setPayTrxId] = useState('');
  const [payPhone, setPayPhone] = useState('');
  const [payNote, setPayNote] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payFeedback, setPayFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const feesEnabled = !entitlements || entitlements.effectiveSettings?.guardianShowFees !== false;

  useEffect(() => {
    if (initialStudentId && children.some((c) => c._id === initialStudentId)) {
      setSelectedChild(initialStudentId);
    }
  }, [initialStudentId, children, setSelectedChild]);

  const loadFees = useCallback(async () => {
    if (!selectedChild || !feesEnabled) return;
    const token = getToken();
    if (!token) return;
    const res = await apiRequest<{ success: boolean; data: Fee[] }>(
      `/api/guardian/children/${selectedChild}/fees`,
      { token }
    );
    if (res.success) {
      const list = res.data || [];
      setFees(list);
      if (payFeeId) {
        const match = list.find((f) => f._id === payFeeId && f.status !== 'paid');
        if (match) {
          setPayModalFee(match);
          setPayAmount(String(match.due_amount || ''));
        }
      }
    }
  }, [selectedChild, feesEnabled, payFeeId]);

  const loadPaymentsAndRequests = useCallback(async () => {
    if (!feesEnabled) return;
    const token = getToken();
    if (!token) return;
    Promise.all([
      apiRequest<{ success: boolean; data: PaymentItem[] }>('/api/guardian/payments', { token }).catch(() => ({ success: false, data: [] as PaymentItem[] })),
      apiRequest<{ success: boolean; data: PaymentRequestItem[] }>('/api/guardian/payment-requests', { token }).catch(() => ({ success: false, data: [] as PaymentRequestItem[] })),
    ]).then(([pRes, rRes]) => {
      if (pRes.success) setPayments(pRes.data || []);
      if (rRes.success) setPaymentRequests(rRes.data || []);
    });
  }, [feesEnabled]);

  useEffect(() => {
    loadFees();
  }, [loadFees]);

  useEffect(() => {
    loadPaymentsAndRequests();
  }, [loadPaymentsAndRequests]);

  function openPayModal(fee: Fee) {
    setPayModalFee(fee);
    setPayAmount(String(fee.due_amount || ''));
    setPayMethod('bkash');
    setPayTrxId('');
    setPayPhone('');
    setPayNote('');
    setPayFeedback(null);
  }

  async function handleSubmitPaymentRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!payModalFee) return;
    const token = getToken();
    if (!token) return;
    setPayFeedback(null);
    setSubmittingPay(true);
    try {
      const res = await apiRequest<{ success: boolean; error?: string }>(
        '/api/guardian/payment-requests',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            feeId: payModalFee._id,
            amount: Number(payAmount),
            paymentMethod: payMethod,
            transactionId: payTrxId.trim(),
            senderPhone: payPhone.trim(),
            note: payNote.trim(),
          }),
        }
      );
      if (res.success) {
        setPayFeedback({ type: 'success', text: t('payRequestSubmitted') });
        await loadPaymentsAndRequests();
        setTimeout(() => setPayModalFee(null), 900);
      } else {
        setPayFeedback({ type: 'error', text: res.error || t('somethingWrong') });
      }
    } catch (err) {
      setPayFeedback({ type: 'error', text: err instanceof Error ? err.message : t('somethingWrong') });
    } finally {
      setSubmittingPay(false);
    }
  }

  const handlePrintReceipt = useCallback(async (paymentId: string) => {
    const token = getToken();
    if (!token) return;
    setPrintingId(paymentId);
    try {
      const res = await apiRequest<{ success: boolean; data: InvoicePayload }>(
        `/api/guardian/payments/${paymentId}`,
        { token }
      );
      if (!res.success || !res.data) return;
      const { payment, fee, student, school } = res.data;
      openInvoiceWindow({
        receiptNo: String(payment._id).slice(-8).toUpperCase(),
        paymentDate: payment.payment_date,
        amount: payment.amount,
        discount: payment.discount,
        note: payment.note,
        collectedBy: payment.created_by?.name,
        fee: {
          category: fee.category || fee.fee_type || 'other',
          month: fee.month,
          description: fee.description,
          total_fee: fee.total_fee,
          paid_amount: fee.paid_amount,
          due_amount: fee.due_amount,
        },
        student: {
          name: student.name,
          class: student.class,
          section: student.section,
          rollNo: student.rollNo,
          fatherName: student.fatherName,
          guardianName: student.guardianName,
          guardianPhone: student.guardianPhone,
        },
        school: {
          name: school.name,
          nameBn: school.nameBn,
          address: school.address,
          contact: school.contact,
          logoUrl: school.logoUrl,
        },
      });
    } finally {
      setPrintingId(null);
    }
  }, []);

  if (!feesEnabled) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center space-y-2">
        <Lock className="h-8 w-8 text-muted-foreground/50" />
        <p className="text-base font-medium text-foreground">{t('feesHiddenTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('feesHiddenDesc')}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (children.length === 0) {
    return <p className="text-center text-muted-foreground py-20">{t('noChildrenAccount')}</p>;
  }

  const totalDue = fees.filter((f) => f.status !== 'paid').reduce((s, f) => s + (f.due_amount || 0), 0);
  const childRequests = paymentRequests.filter((r) => !selectedChild || r.student_id?._id === selectedChild);
  const pendingFeeIds = new Set(childRequests.filter((r) => r.status === 'pending').map((r) => r.fee_id?._id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-xl font-bold text-foreground">{t('feesTitle')}</h2>
        {children.length > 1 && (
          <select
            value={selectedChild}
            onChange={(e) => setSelectedChild(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
          >
            {children.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} ({t('class')} {c.class})
              </option>
            ))}
          </select>
        )}
      </div>

      {totalDue > 0 && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
          <p className="text-sm text-muted-foreground">{t('totalDue')}</p>
          <p className="text-2xl font-bold text-red-500">৳{totalDue.toLocaleString()}</p>
        </div>
      )}

      {/* Fees table */}
      {fees.length === 0 ? (
        <p className="text-center text-muted-foreground py-10">{t('noFees')}</p>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-medium">{t('category')}</th>
                  <th className="px-4 py-2.5 text-left text-muted-foreground font-medium">{t('month')}</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('total')}</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('paidCol')}</th>
                  <th className="px-4 py-2.5 text-right text-muted-foreground font-medium">{t('due')}</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">{t('status')}</th>
                  <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">{t('action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {fees.map((fee) => (
                  <tr key={fee._id}>
                    <td className="px-4 py-2.5 text-foreground capitalize">{fee.category?.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{fee.month || '-'}</td>
                    <td className="px-4 py-2.5 text-right text-foreground">৳{fee.total_fee?.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right text-foreground">৳{fee.paid_amount?.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-right text-foreground">৳{fee.due_amount?.toLocaleString()}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                        fee.status === 'paid'
                          ? 'bg-green-500/10 text-green-500'
                          : fee.status === 'partial'
                          ? 'bg-yellow-500/10 text-yellow-500'
                          : 'bg-red-500/10 text-red-500'
                      }`}>
                        {fee.status === 'paid' ? t('paidStatus') : fee.status === 'partial' ? t('partialStatus') : t('unpaidStatus')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      {fee.status !== 'paid' && (
                        pendingFeeIds.has(fee._id) ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            <Clock className="h-3 w-3" /> {t('pendingVerification')}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openPayModal(fee)}
                            className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                          >
                            <CreditCard className="h-3 w-3" /> {t('payNow')}
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Submitted payment requests */}
      {childRequests.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h3 className="font-semibold text-foreground text-sm">{t('paymentRequestsTitle')}</h3>
          </div>
          <div className="divide-y divide-border">
            {childRequests.map((reqItem) => (
              <div key={reqItem._id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-medium text-foreground capitalize">
                    {(reqItem.fee_id?.category || 'Fee').replace(/_/g, ' ')}
                    {reqItem.fee_id?.month ? ` · ${reqItem.fee_id.month}` : ''} — ৳{reqItem.amount.toLocaleString()}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {reqItem.paymentMethod.toUpperCase()} · TrxID: <span className="font-mono">{reqItem.transactionId}</span>
                    {reqItem.senderPhone ? ` · ${reqItem.senderPhone}` : ''}
                  </p>
                  {reqItem.status === 'rejected' && reqItem.rejectionReason && (
                    <p className="text-xs text-red-500 mt-0.5">{reqItem.rejectionReason}</p>
                  )}
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  reqItem.status === 'approved'
                    ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                    : reqItem.status === 'rejected'
                    ? 'bg-red-500/10 text-red-500'
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                }`}>
                  {reqItem.status === 'approved' ? <CheckCircle2 className="h-3 w-3" /> : reqItem.status === 'rejected' ? <XCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {reqItem.status === 'approved' ? t('approvedStatus') : reqItem.status === 'rejected' ? t('rejectedStatus') : t('pendingStatus')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payment history */}
      {selectedChild && (() => {
        const childPayments = payments.filter((p) => p.student?._id === selectedChild);
        if (childPayments.length === 0) return null;
        return (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="font-semibold text-foreground text-sm">{t('paymentHistory')}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{t('printReceiptHint')}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-xs">
                    <th className="px-4 py-2 text-left text-muted-foreground font-medium">{t('date')}</th>
                    <th className="px-4 py-2 text-left text-muted-foreground font-medium">{t('category')}</th>
                    <th className="px-4 py-2 text-left text-muted-foreground font-medium">{t('month')}</th>
                    <th className="px-4 py-2 text-right text-muted-foreground font-medium">{t('amount')}</th>
                    <th className="px-4 py-2 text-center text-muted-foreground font-medium">{t('receipt')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {childPayments.map((p) => (
                    <tr key={p._id}>
                      <td className="px-4 py-2 text-xs text-muted-foreground">
                        {new Date(p.payment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="px-4 py-2 text-foreground capitalize">{(p.fee?.category || '—').replace(/_/g, ' ')}</td>
                      <td className="px-4 py-2 text-muted-foreground">{p.fee?.month || '—'}</td>
                      <td className="px-4 py-2 text-right text-foreground font-medium">৳{p.amount.toLocaleString()}</td>
                      <td className="px-4 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handlePrintReceipt(p._id)}
                          disabled={printingId === p._id}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
                          title="Print money receipt"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          {printingId === p._id ? t('loadingReceipt') : t('print')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Payment Request Modal */}
      {payModalFee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-foreground">{t('submitPaymentTitle')}</h3>
              <button type="button" onClick={() => setPayModalFee(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground capitalize">
              {payModalFee.category?.replace(/_/g, ' ')} {payModalFee.month ? `(${payModalFee.month})` : ''} · {t('due')}: ৳{payModalFee.due_amount.toLocaleString()}
            </p>
            <form onSubmit={handleSubmitPaymentRequest} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">{t('paymentMethodLabel')}</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="rocket">Rocket</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">{t('amount')}</label>
                  <input
                    type="number"
                    min={1}
                    max={payModalFee.due_amount}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">{t('transactionIdLabel')}</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 9K4A7B2C1D"
                  value={payTrxId}
                  onChange={(e) => setPayTrxId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">{t('senderPhoneLabel')}</label>
                <input
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={payPhone}
                  onChange={(e) => setPayPhone(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">{t('noteLabel')}</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              {payFeedback && (
                <p className={`text-xs ${payFeedback.type === 'success' ? 'text-green-600' : 'text-red-500'}`}>
                  {payFeedback.text}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalFee(null)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  {t('cancelLabel')}
                </button>
                <button
                  type="submit"
                  disabled={submittingPay}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {submittingPay ? t('processing') : t('submitPaymentBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GuardianFeesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <GuardianFeesContent />
    </Suspense>
  );
}
