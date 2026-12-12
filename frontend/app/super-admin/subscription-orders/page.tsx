'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSuperAdmin } from '@/context/SuperAdminContext';
import { apiRequest } from '@/lib/api';
import type { SubscriptionOrder } from '@/types/superAdmin';
import toast from 'react-hot-toast';
import { Loader2, CheckCircle2, Clock, XCircle, Receipt } from 'lucide-react';

const STATUS_TABS = ['all', 'pending', 'approved', 'rejected'] as const;

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof CheckCircle2 }> = {
  pending:  { label: 'Pending',  color: 'text-amber-400 bg-amber-500/10',   icon: Clock },
  approved: { label: 'Approved', color: 'text-emerald-400 bg-emerald-500/10', icon: CheckCircle2 },
  rejected: { label: 'Rejected', color: 'text-red-400 bg-red-500/10',       icon: XCircle },
};

export default function SuperAdminSubscriptionOrdersPage() {
  const { token } = useSuperAdmin();

  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof STATUS_TABS[number]>('pending');
  const [actionId, setActionId] = useState<string | null>(null);

  // Reject modal state
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadOrders = useCallback(async (p = 1, statusFilter = tab) => {
    if (!token) return;
    setLoading(true);
    try {
      const query = statusFilter === 'all' ? '' : `&status=${statusFilter}`;
      const res = await apiRequest<{
        success: boolean;
        data: SubscriptionOrder[];
        total: number;
        totalPages: number;
      }>(`/api/super-admin/subscription-orders?page=${p}&limit=15${query}`, { token });
      setOrders(res.data || []);
      setTotalPages(res.totalPages || 1);
      setPage(p);
    } catch {
      toast.error('Failed to load subscription orders.');
    } finally {
      setLoading(false);
    }
  }, [token, tab]);

  useEffect(() => { loadOrders(1, tab); }, [tab, loadOrders]);

  const handleApprove = async (orderId: string) => {
    if (!token) return;
    setActionId(orderId);
    try {
      const res = await apiRequest<{
        success: boolean;
        data?: { bonusSmsCredited?: number };
      }>(`/api/super-admin/subscription-orders/${orderId}/approve`, {
        method: 'PUT',
        body: JSON.stringify({}),
        token,
      });
      const bonus = res.data?.bonusSmsCredited || 0;
      toast.success(
        bonus > 0
          ? `Order approved! Plan activated & ${bonus} bonus SMS credited.`
          : 'Order approved! Plan activated.'
      );
      loadOrders(page, tab);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to approve order.');
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (orderId: string) => {
    if (!token) return;
    setActionId(orderId);
    try {
      await apiRequest(`/api/super-admin/subscription-orders/${orderId}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ reason: rejectReason }),
        token,
      });
      toast.success('Order rejected.');
      setRejectId(null);
      setRejectReason('');
      loadOrders(page, tab);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to reject order.');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-zinc-100">Subscription Orders</h2>
        <p className="text-sm text-zinc-500 mt-0.5">
          Review manual plan upgrade and renewal payments submitted by schools.
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1 bg-zinc-900 p-1 rounded-lg w-fit border border-zinc-800/60">
        {STATUS_TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
              tab === t ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Orders Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        {loading && orders.length === 0 ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-zinc-600" />
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-12">
            <Receipt className="w-8 h-8 text-zinc-700 mx-auto mb-2" />
            <p className="text-sm text-zinc-600">No subscription orders found.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 bg-zinc-800/30">
                    <th className="text-left px-4 py-2.5 font-medium text-zinc-500">Date</th>
                    <th className="text-left px-4 py-2.5 font-medium text-zinc-500">School</th>
                    <th className="text-left px-4 py-2.5 font-medium text-zinc-500">Plan & Cycle</th>
                    <th className="text-right px-4 py-2.5 font-medium text-zinc-500">Amount</th>
                    <th className="text-left px-4 py-2.5 font-medium text-zinc-500">Payment</th>
                    <th className="text-left px-4 py-2.5 font-medium text-zinc-500">Status</th>
                    <th className="text-center px-4 py-2.5 font-medium text-zinc-500">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                    const Icon = cfg.icon;
                    return (
                      <tr key={order._id} className="border-b border-zinc-800/50 last:border-0 hover:bg-zinc-800/20">
                        <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                          {new Date(order.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          {order.school ? (
                            <Link
                              href={`/super-admin/schools/${order.school._id}`}
                              className="text-zinc-200 hover:text-indigo-400 font-medium transition-colors"
                            >
                              {order.school.name}
                            </Link>
                          ) : (
                            <span className="text-zinc-500">—</span>
                          )}
                          <p className="text-zinc-600 text-xs">
                            {order.school?.slug || order.school_id}
                            {order.school?.plan_slug ? ` · current: ${order.school.plan_slug}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold capitalize bg-indigo-500/15 text-indigo-300">
                            {order.plan_name || order.requested_plan_slug}
                          </span>
                          <p className="text-xs text-zinc-500 mt-0.5 capitalize">
                            {order.billing_cycle} · {order.duration_months} mo
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-zinc-200 whitespace-nowrap">
                          ৳{order.amount.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-400">
                          <span className="uppercase font-medium text-zinc-300">{order.payment_method}</span>
                          <div className="text-zinc-500 mt-0.5">
                            {order.sender_last4 && <span>****{order.sender_last4}</span>}
                            {order.manual_trxid && <span className="ml-1.5 font-mono">TrxID: {order.manual_trxid}</span>}
                          </div>
                          {order.note && <p className="text-zinc-500 italic mt-0.5">{order.note}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${cfg.color}`}>
                            <Icon className="w-3 h-3" /> {cfg.label}
                          </span>
                          {order.reject_reason && (
                            <p className="text-xs text-red-400/80 mt-0.5">{order.reject_reason}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {order.status === 'pending' ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => handleApprove(order._id)}
                                disabled={actionId === order._id}
                                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                              >
                                {actionId === order._id ? '...' : 'Approve'}
                              </button>
                              <button
                                onClick={() => { setRejectId(order._id); setRejectReason(''); }}
                                disabled={actionId === order._id}
                                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-red-600/20 text-red-400 hover:bg-red-600/30 disabled:opacity-50 transition-colors"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800">
                <span className="text-xs text-zinc-500">Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => loadOrders(page - 1, tab)}
                    className="px-3 py-1 text-xs rounded-lg border border-zinc-700 text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
                  >
                    Prev
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => loadOrders(page + 1, tab)}
                    className="px-3 py-1 text-xs rounded-lg border border-zinc-700 text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Reject Reason Modal */}
      {rejectId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-semibold text-white">Reject Subscription Order</h3>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Reason (shown to school)</label>
              <input
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Transaction ID not found"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectId(null)}
                className="px-4 py-2 text-xs text-zinc-400 border border-zinc-700 rounded-xl hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={() => handleReject(rejectId)}
                disabled={actionId === rejectId}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-500 disabled:opacity-50 rounded-xl"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
