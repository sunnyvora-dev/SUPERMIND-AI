import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  Package,
  Check,
  RefreshCw,
  Users,
  PieChart,
  Search,
  Filter,
  CheckCircle,
  Clock,
  XCircle,
  RotateCcw,
  ShieldCheck,
  FileText,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { adminService } from '../../services/adminService';
import { InvoiceModal } from '../../components/billing/InvoiceModal';

export const AdminBillingPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'orders' | 'tiers' | 'gateways'>('orders');

  const [billingData, setBillingData] = useState<any>(null);
  const [paymentsData, setPaymentsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [page, setPage] = useState(1);

  // Refund Modal State
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  // View Invoice Modal
  const [viewInvoice, setViewInvoice] = useState<any>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [billing, payments] = await Promise.all([
        adminService.getBilling(),
        adminService.getAdminPayments({
          page,
          limit: 15,
          search: searchTerm || undefined,
          status: statusFilter || undefined,
          provider: providerFilter || undefined,
        }),
      ]);
      setBillingData(billing);
      setPaymentsData(payments);
    } catch (err) {
      console.error('Failed to fetch admin billing:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, statusFilter, providerFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchData();
  };

  const handleExecuteRefund = async () => {
    if (!refundOrderId) return;
    setRefunding(true);
    setRefundError(null);

    try {
      await adminService.refundAdminOrder(refundOrderId, refundReason);
      setRefundOrderId(null);
      setRefundReason('');
      await fetchData();
    } catch (err: any) {
      setRefundError(err.message || 'Refund processing failed');
    } finally {
      setRefunding(false);
    }
  };

  const formatInr = (val: number) => `₹${Number(val || 0).toLocaleString()}`;
  const formatUsd = (val: number) => `$${Number(val || 0).toFixed(2)}`;

  const totalCollectedRevenue = paymentsData?.summary?.totalRevenue || 0;
  const totalPaidOrders = paymentsData?.summary?.totalPaidOrders || 0;
  const totalPendingOrders = paymentsData?.summary?.totalPendingOrders || 0;
  const totalFailedOrders = paymentsData?.summary?.totalFailedOrders || 0;

  return (
    <div className="space-y-6 animate-fadeIn text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            Payment Infrastructure & Revenue
            <span className="text-[10px] font-mono font-normal px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              GATEWAY LIVE
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time transaction settlement, payment gateway status, GST compliance, and reverse entitlement controls.
          </p>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl liquid-glass text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white/40 dark:hover:bg-white/10 transition-all self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-500' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl liquid-glass-card hover:border-sky-500/40 transition-all space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Settled Revenue</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-sans text-slate-900 dark:text-white">
            {formatInr(totalCollectedRevenue)}
          </div>
          <div className="text-[10px] text-emerald-500 font-mono flex items-center gap-1">
            <CheckCircle className="w-3 h-3" /> {totalPaidOrders} Verified Paid Orders
          </div>
        </div>

        <div className="p-5 rounded-2xl liquid-glass-card hover:border-sky-500/40 transition-all space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Monthly Run Rate (MRR)</span>
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-500">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-sans text-slate-900 dark:text-white">
            {formatInr(billingData?.revenue?.monthlyRecurringRevenue * 83 || 0)}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {billingData?.totalSubscribers || 0} active subscribers
          </div>
        </div>

        <div className="p-5 rounded-2xl liquid-glass-card hover:border-sky-500/40 transition-all space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Provider Token Expenses</span>
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-500">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold font-sans text-slate-900 dark:text-white">
            {formatUsd(billingData?.revenue?.totalProviderCost || 0)}
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Direct Anthropic, OpenAI & Gemini cost
          </div>
        </div>

        <div className="p-5 rounded-2xl liquid-glass-card hover:border-sky-500/40 transition-all space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Transaction Health</span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500">
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm font-bold text-slate-900 dark:text-white mt-1">
            <span className="text-emerald-500">{totalPaidOrders} Paid</span>
            <span className="text-amber-500">{totalPendingOrders} Pend</span>
            <span className="text-rose-500">{totalFailedOrders} Fail</span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            Replay-guarded webhook telemetry
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-white/10 gap-2">
        <button
          onClick={() => setActiveTab('orders')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'orders'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Customer Transactions ({paymentsData?.pagination?.total || 0})
        </button>
        <button
          onClick={() => setActiveTab('tiers')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'tiers'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Subscription Tiers & Allocations
        </button>
        <button
          onClick={() => setActiveTab('gateways')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'gateways'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Payment Gateways & Webhooks
        </button>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: TRANSACTIONS & REFUNDS */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search order # or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500/50"
              />
            </form>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
              </select>

              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none"
              >
                <option value="">All Providers</option>
                <option value="RAZORPAY">Razorpay</option>
                <option value="CASHFREE">Cashfree</option>
                <option value="STRIPE">Stripe</option>
              </select>
            </div>
          </div>

          {/* Orders Table */}
          <div className="liquid-glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 uppercase tracking-wider text-[10px] bg-slate-50/50 dark:bg-white/5">
                    <th className="py-3 px-4 font-bold">Order #</th>
                    <th className="py-3 px-4 font-bold">Customer</th>
                    <th className="py-3 px-4 font-bold">Product Type</th>
                    <th className="py-3 px-4 font-bold">Provider</th>
                    <th className="py-3 px-4 font-bold">Amount</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold">Date</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {!paymentsData?.orders || paymentsData.orders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No transactions found matching criteria.
                      </td>
                    </tr>
                  ) : (
                    paymentsData.orders.map((o: any) => (
                      <tr key={o.id} className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {o.orderNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{o.user?.email}</div>
                          <div className="text-[10px] text-slate-400">{o.user?.name || 'Customer'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium text-[10px]">
                            {o.type === 'SUBSCRIPTION' ? `Plan: ${o.planId}` : `Pack: ${o.creditAmount?.toLocaleString()} Tokens`}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-600 dark:text-slate-300">
                          {o.provider}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {o.currency === 'INR' ? '₹' : '$'}{o.amount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            o.status === 'PAID'
                              ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                              : o.status === 'PENDING'
                              ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                              : o.status === 'REFUNDED'
                              ? 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
                              : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                          }`}>
                            {o.status === 'PAID' && <CheckCircle className="w-3 h-3" />}
                            {o.status === 'PENDING' && <Clock className="w-3 h-3" />}
                            {o.status === 'REFUNDED' && <RotateCcw className="w-3 h-3" />}
                            {o.status === 'FAILED' && <XCircle className="w-3 h-3" />}
                            <span>{o.status}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {new Date(o.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          {o.invoice && (
                            <button
                              onClick={() => setViewInvoice({ ...o.invoice, order: o })}
                              className="px-2 py-1 rounded-lg bg-sky-500/10 text-sky-500 hover:bg-sky-500 hover:text-white transition-colors text-[10px] font-semibold cursor-pointer"
                            >
                              Invoice
                            </button>
                          )}
                          {o.status === 'PAID' && (
                            <button
                              onClick={() => {
                                setRefundOrderId(o.id);
                                setRefundReason('');
                                setRefundError(null);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-colors text-[10px] font-semibold cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {paymentsData?.pagination && paymentsData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-slate-200 dark:border-white/10 text-xs">
                <span className="text-slate-500">
                  Page {paymentsData.pagination.page} of {paymentsData.pagination.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(p - 1, 1))}
                    className="px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= paymentsData.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: TIERS MATRIX */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'tiers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {(billingData?.tiers || []).map((t: any) => (
            <div key={t.id} className="liquid-glass-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {t.name}
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${t.badgeColor}`}>
                  {t.activeUsers} Users
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {t.price}
              </div>
              <div className="text-xs text-slate-500">
                Token Allowance: <span className="font-semibold text-slate-700 dark:text-slate-300">{t.monthlyTokens} tokens/mo</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 3: GATEWAYS & WEBHOOK TELEMETRY */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'gateways' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {/* Razorpay */}
            <div className="liquid-glass-card rounded-2xl p-6 space-y-4 border-l-4 border-l-sky-500">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-900 dark:text-white">Razorpay Payments</div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold">
                  ACTIVE PRIMARY
                </span>
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <div>Standard Checkout: <span className="font-semibold text-slate-800 dark:text-slate-200">UPI, QR, Cards, NetBanking</span></div>
                <div>Currency: <span className="font-semibold text-slate-800 dark:text-slate-200">INR (₹)</span></div>
                <div>Webhook URI: <span className="font-mono text-[10px] text-sky-500">/api/payments/webhook/razorpay</span></div>
                <div>Signature Verification: <span className="text-emerald-500 font-semibold">HMAC-SHA256</span></div>
              </div>
            </div>

            {/* Cashfree */}
            <div className="liquid-glass-card rounded-2xl p-6 space-y-4 border-l-4 border-l-amber-500">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-900 dark:text-white">Cashfree PG</div>
                <span className="px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-400 text-[10px] font-bold">
                  READY STANDBY
                </span>
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <div>API Protocol: <span className="font-semibold text-slate-800 dark:text-slate-200">v2023-08-01</span></div>
                <div>Currency: <span className="font-semibold text-slate-800 dark:text-slate-200">INR (₹)</span></div>
                <div>Webhook URI: <span className="font-mono text-[10px] text-sky-500">/api/payments/webhook/cashfree</span></div>
                <div>Signature Verification: <span className="text-emerald-500 font-semibold">Base64 HMAC</span></div>
              </div>
            </div>

            {/* Stripe */}
            <div className="liquid-glass-card rounded-2xl p-6 space-y-4 border-l-4 border-l-purple-500">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-900 dark:text-white">Stripe Elements</div>
                <span className="px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-400 text-[10px] font-bold">
                  GLOBAL EXPORT
                </span>
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <div>Engine: <span className="font-semibold text-slate-800 dark:text-slate-200">PaymentIntents API</span></div>
                <div>Currency: <span className="font-semibold text-slate-800 dark:text-slate-200">USD / Multi-Currency</span></div>
                <div>Webhook URI: <span className="font-mono text-[10px] text-sky-500">/api/payments/webhook/stripe</span></div>
                <div>Signature Verification: <span className="text-emerald-500 font-semibold">Stripe-Signature</span></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Refund Confirmation Modal */}
      {refundOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-500" /> Confirm Order Refund
            </h3>
            <p className="text-xs text-slate-500">
              This will contact the payment gateway, issue a full refund to the customer's payment method, and revoke granted plan/token entitlements.
            </p>

            {refundError && (
              <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs">
                {refundError}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Reason for Refund (Saved to Audit Log)
              </label>
              <input
                type="text"
                placeholder="Customer request / duplicate charge"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundOrderId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={refunding}
                onClick={handleExecuteRefund}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {refunding ? 'Processing Refund...' : 'Issue Full Refund'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Modal for Admin */}
      <InvoiceModal
        isOpen={!!viewInvoice}
        onClose={() => setViewInvoice(null)}
        invoice={viewInvoice}
      />
    </div>
  );
};

export default AdminBillingPage;
