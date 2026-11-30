import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Zap,
  Check,
  ShieldCheck,
  Clock,
  Download,
  AlertCircle,
  FileText,
  ChevronRight,
  Sparkles,
  RefreshCw,
  XCircle,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  paymentService,
  PlanItem,
  CreditPackItem,
  BillingOverviewResponse,
  InvoiceDetail,
  DEFAULT_PLANS,
  DEFAULT_CREDIT_PACKS,
} from '../services/paymentService';
import { CheckoutModal } from '../components/billing/CheckoutModal';
import { InvoiceModal } from '../components/billing/InvoiceModal';

export const BillingPage: React.FC = () => {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'plans' | 'credits' | 'invoices' | 'settings'>('plans');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('ANNUAL');

  // Initialize with DEFAULT_PLANS & DEFAULT_CREDIT_PACKS so plans are ALWAYS visible
  const [plans, setPlans] = useState<PlanItem[]>(DEFAULT_PLANS);
  const [creditPacks, setCreditPacks] = useState<CreditPackItem[]>(DEFAULT_CREDIT_PACKS);
  const [billingOverview, setBillingOverview] = useState<BillingOverviewResponse | null>(null);
  const [invoices, setInvoices] = useState<InvoiceDetail[]>([]);
  const [loading, setLoading] = useState(false);

  // Modal States
  const [checkoutProduct, setCheckoutProduct] = useState<{
    type: 'SUBSCRIPTION' | 'CREDIT_PACK';
    plan?: PlanItem;
    pack?: CreditPackItem;
    billingCycle?: 'MONTHLY' | 'ANNUAL';
  } | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDetail | null>(null);

  // Subscription Cancellation State
  const [cancelling, setCancelling] = useState(false);
  const [cancelMessage, setCancelMessage] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const plansData = await paymentService.getPlans();
      if (plansData?.plans?.length) setPlans(plansData.plans);
      if (plansData?.creditPacks?.length) setCreditPacks(plansData.creditPacks);
    } catch (e) {
      console.warn('Using default plans:', e);
    }

    try {
      const overviewData = await paymentService.getMyBilling();
      setBillingOverview(overviewData);
    } catch (e) {
      // User may not have active paid billing yet
    }

    try {
      const invoicesData = await paymentService.getMyInvoices();
      setInvoices(invoicesData);
    } catch (e) {
      // No invoices yet
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCancelSub = async () => {
    if (!window.confirm('Are you sure you want to stop automatic renewal for your subscription?')) {
      return;
    }
    setCancelling(true);
    try {
      await paymentService.cancelSubscription();
      setCancelMessage('Auto-renewal has been cancelled. Your benefits remain active until the period ends.');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to cancel subscription');
    } finally {
      setCancelling(false);
    }
  };

  const currentTier = user?.tier || 'FREE_TRIAL';

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8 text-left">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-[10px] tracking-wider uppercase px-2 py-0.5 rounded border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-500">
              Billing & Entitlements
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Workspace Subscriptions & Usage
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage your AI routing plans, token balances, and tax-compliant Indian GST invoices.
          </p>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-500' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Account Snapshot Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="liquid-glass-card rounded-2xl p-5 space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-sky-500" /> Active Plan Tier
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white">
            {billingOverview?.planName || currentTier}
          </div>
          <div className="text-[11px] text-slate-500">
            {billingOverview?.planMonthlyTokens.toLocaleString()} included tokens/month
          </div>
        </div>

        <div className="liquid-glass-card rounded-2xl p-5 space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-500" /> Purchased Credit Balance
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-white">
            {(billingOverview?.creditWallet.balance || 0).toLocaleString()} <span className="text-xs font-normal text-slate-400">tokens</span>
          </div>
          <div className="text-[11px] text-slate-500">
            Lifetime purchased: {(billingOverview?.creditWallet.lifetimePurchased || 0).toLocaleString()}
          </div>
        </div>

        <div className="liquid-glass-card rounded-2xl p-5 space-y-1">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-emerald-500" /> Current Period Expiry
          </div>
          <div className="text-base font-bold text-slate-900 dark:text-white">
            {billingOverview?.subscription.currentPeriodEnd
              ? new Date(billingOverview.subscription.currentPeriodEnd).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Lifetime Free Access'}
          </div>
          <div className="text-[11px] text-slate-500">
            {billingOverview?.subscription.cancelAtPeriodEnd
              ? 'Cancels at end of cycle'
              : 'Auto-renews via standard gateway'}
          </div>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="flex border-b border-slate-200 dark:border-white/10 gap-2">
        <button
          onClick={() => setActiveTab('plans')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'plans'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Subscription Plans
        </button>
        <button
          onClick={() => setActiveTab('credits')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'credits'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Token Addon Packs
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'invoices'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Invoices & History ({invoices.length})
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${
            activeTab === 'settings'
              ? 'border-sky-500 text-sky-500'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Subscription Settings
        </button>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: SUBSCRIPTION PLANS */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          {/* Annual vs Monthly Toggle */}
          <div className="flex items-center justify-center gap-3">
            <span className={`text-xs font-semibold ${billingCycle === 'MONTHLY' ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>
              Monthly
            </span>
            <button
              type="button"
              onClick={() => setBillingCycle(billingCycle === 'MONTHLY' ? 'ANNUAL' : 'MONTHLY')}
              className="relative inline-flex h-6 w-11 items-center rounded-full bg-slate-200 dark:bg-slate-700 transition-colors"
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-sky-500 transition-transform ${
                  billingCycle === 'ANNUAL' ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            <span className={`text-xs font-semibold flex items-center gap-1.5 ${billingCycle === 'ANNUAL' ? 'text-slate-900 dark:text-white' : 'text-slate-500'}`}>
              <span>Annual Billing</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold">
                Save 17%
              </span>
            </span>
          </div>

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {plans.map((p) => {
              const isCurrent = currentTier === p.tier;
              const price = billingCycle === 'ANNUAL' ? p.priceAnnualInr : p.priceMonthlyInr;
              const periodLabel = billingCycle === 'ANNUAL' ? '/year' : '/month';

              return (
                <div
                  key={p.id}
                  className={`liquid-glass-card rounded-2xl p-6 flex flex-col justify-between relative transition-all duration-200 ${
                    p.isPopular ? 'border-sky-500/60 ring-1 ring-sky-500/30' : ''
                  }`}
                >
                  {p.isPopular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-[10px] font-bold shadow-md shadow-sky-500/20 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Most Popular
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{p.name}</h3>
                      <p className="text-[11px] text-slate-500 mt-1 min-h-[30px]">{p.description}</p>
                    </div>

                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white">
                          ₹{price.toLocaleString()}
                        </span>
                        <span className="text-xs text-slate-500">{p.tier === 'FREE_TRIAL' ? 'free' : periodLabel}</span>
                      </div>
                      <div className="text-[11px] text-sky-500 font-semibold mt-1">
                        {p.monthlyTokens.toLocaleString()} tokens / month
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/5">
                      {p.features.map((f, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-6">
                    {isCurrent ? (
                      <div className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-500 text-center font-bold text-xs">
                        Current Active Tier
                      </div>
                    ) : p.tier === 'FREE_TRIAL' ? (
                      <div className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-400 text-center font-medium text-xs">
                        Included by Default
                      </div>
                    ) : (
                      <button
                        onClick={() =>
                          setCheckoutProduct({
                            type: 'SUBSCRIPTION',
                            plan: p,
                            billingCycle,
                          })
                        }
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs shadow-md shadow-sky-500/20 hover:from-sky-600 hover:to-cyan-600 active:scale-[0.99] transition-all cursor-pointer"
                      >
                        Upgrade to {p.name}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: TOKEN ADDON PACKS */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'credits' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Never Run Out of Reasoning Quota
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add extra tokens to your workspace anytime. Token booster packs never expire and roll over indefinitely.
              </div>
            </div>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 shrink-0">
              <Zap className="w-4 h-4 text-amber-500" />
              <div className="text-xs">
                <span className="text-slate-500">Current Balance: </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {(billingOverview?.creditWallet.balance || 0).toLocaleString()} tokens
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {creditPacks.map((pack) => (
              <div
                key={pack.id}
                className={`liquid-glass-card rounded-2xl p-6 flex flex-col justify-between space-y-4 relative ${
                  pack.isPopular ? 'border-sky-500/60 ring-1 ring-sky-500/30' : ''
                }`}
              >
                {pack.isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 text-white text-[10px] font-bold shadow-md shadow-sky-500/20 uppercase tracking-wider">
                    Recommended
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold text-sky-500">{pack.name}</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                    +{pack.tokenAmount.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{pack.description}</div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-white/5">
                  <div className="text-lg font-bold text-slate-900 dark:text-white mb-3">
                    ₹{pack.priceInr.toLocaleString()}
                  </div>
                  <button
                    onClick={() =>
                      setCheckoutProduct({
                        type: 'CREDIT_PACK',
                        pack,
                      })
                    }
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs shadow-md shadow-sky-500/20 hover:from-sky-600 hover:to-cyan-600 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    Top Up Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 3: INVOICES & TRANSACTIONS */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          <div className="liquid-glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 uppercase tracking-wider text-[10px] bg-slate-50/50 dark:bg-white/5">
                    <th className="py-3 px-4 font-bold">Invoice Number</th>
                    <th className="py-3 px-4 font-bold">Date</th>
                    <th className="py-3 px-4 font-bold">Description</th>
                    <th className="py-3 px-4 font-bold">Amount</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No transactions or invoices recorded yet.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {new Date(inv.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                          {inv.order?.type === 'SUBSCRIPTION'
                            ? `Plan: ${inv.order.planId}`
                            : `Token Pack: ${inv.order?.creditAmount?.toLocaleString()}`}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {inv.currency === 'INR' ? '₹' : '$'}{inv.totalAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            inv.status === 'PAID'
                              ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                          }`}>
                            <CheckCircle className="w-3 h-3" /> {inv.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => setSelectedInvoice(inv)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-500 hover:bg-sky-500 hover:text-white transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>View Tax Invoice</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 4: SUBSCRIPTION SETTINGS */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          {cancelMessage && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-semibold flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> {cancelMessage}
            </div>
          )}

          <div className="liquid-glass-card rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-sky-500" /> Plan Renewal & Cancellation
            </h2>

            <div className="space-y-3 pt-2 text-xs">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Auto-Renewal Status</div>
                  <div className="text-[11px] text-slate-500">
                    {billingOverview?.subscription.cancelAtPeriodEnd
                      ? 'Scheduled to end at period termination. No further billing.'
                      : 'Active. Subscription will automatically renew on the renewal date.'}
                  </div>
                </div>
                <div>
                  {currentTier !== 'FREE_TRIAL' && !billingOverview?.subscription.cancelAtPeriodEnd && (
                    <button
                      onClick={handleCancelSub}
                      disabled={cancelling}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 font-bold hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                    >
                      {cancelling ? 'Processing...' : 'Stop Auto-Renewal'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="liquid-glass-card rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-500" /> Business Tax & Invoicing Information
            </h2>
            <div className="text-xs text-slate-500 space-y-1">
              <div>Entity: <span className="text-slate-800 dark:text-slate-200 font-semibold">SuperMind AI Technologies Pvt Ltd</span></div>
              <div>Registered GSTIN: <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold">27AABCS1429B1Z</span></div>
              <div>SAC Classification: <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold">998313 (Information Technology Software Services)</span></div>
              <div>Standard GST Rate: <span className="text-slate-800 dark:text-slate-200 font-semibold">18.0%</span></div>
              <div className="pt-2 text-[11px]">
                Invoices issued meet all legal provisions of the Indian Goods and Services Tax Act. For custom GST invoices or enterprise vendor onboarding, contact <span className="text-sky-500 font-semibold">finance@supermind.ai</span>.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={!!checkoutProduct}
        onClose={() => setCheckoutProduct(null)}
        product={checkoutProduct}
        onSuccess={fetchData}
      />

      {/* Tax Invoice Modal */}
      <InvoiceModal
        isOpen={!!selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
        invoice={selectedInvoice}
      />
    </div>
  );
};
