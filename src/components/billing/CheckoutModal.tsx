import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle,
  AlertCircle,
  Loader2,
  Lock,
  Sparkles,
  CreditCard,
  QrCode,
  Building2,
} from 'lucide-react';
import { paymentService, PlanItem, CreditPackItem } from '../../services/paymentService';
import { useAuth } from '../../context/AuthContext';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: {
    type: 'SUBSCRIPTION' | 'CREDIT_PACK';
    plan?: PlanItem;
    pack?: CreditPackItem;
    billingCycle?: 'MONTHLY' | 'ANNUAL';
  } | null;
  onSuccess: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  product,
  onSuccess,
}) => {
  const { user, refreshUser } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'REVIEW' | 'GATEWAY_PROMPT' | 'SIMULATOR' | 'SUCCESS'>('REVIEW');
  const [customerGstin, setCustomerGstin] = useState('');
  const [createdOrder, setCreatedOrder] = useState<any>(null);
  const [fulfilledInvoice, setFulfilledInvoice] = useState<any>(null);

  if (!isOpen || !product) return null;

  const isSubscription = product.type === 'SUBSCRIPTION';
  const isAnnual = product.billingCycle === 'ANNUAL';

  const productName = isSubscription
    ? `${product.plan?.name} (${isAnnual ? 'Annual Billing' : 'Monthly Billing'})`
    : product.pack?.name;

  const tokenAllowance = isSubscription
    ? `${(product.plan?.monthlyTokens || 0).toLocaleString()} tokens/mo`
    : `${(product.pack?.tokenAmount || 0).toLocaleString()} extra tokens`;

  const totalAmount = isSubscription
    ? isAnnual
      ? product.plan?.priceAnnualInr || 0
      : product.plan?.priceMonthlyInr || 0
    : product.pack?.priceInr || 0;

  // 18% GST calculation (inclusive display)
  const subtotal = Number((totalAmount / 1.18).toFixed(2));
  const gstAmount = Number((totalAmount - subtotal).toFixed(2));

  const handleInitiateOrder = async () => {
    setLoading(true);
    setError(null);

    try {
      const orderRes = await paymentService.createOrder({
        type: product.type,
        planId: product.plan?.id,
        creditPackId: product.pack?.id,
        billingCycle: product.billingCycle,
        currency: 'INR',
        idempotencyKey: `idemp_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      });

      setCreatedOrder(orderRes);

      // Check if real Razorpay keys are loaded
      const isSimulated = orderRes.gateway?.providerPayload?.simulated;
      const keyId = orderRes.gateway?.keyId;

      if (!isSimulated && keyId && !keyId.includes('placeholder')) {
        // Real Razorpay Flow
        await paymentService.loadRazorpayScript();
        if ((window as any).Razorpay) {
          const rzp = new (window as any).Razorpay({
            key: keyId,
            amount: orderRes.gateway.amount * 100,
            currency: orderRes.gateway.currency || 'INR',
            name: 'SuperMind AI',
            description: productName,
            order_id: orderRes.gateway.gatewayOrderId,
            prefill: {
              name: user?.name,
              email: user?.email,
            },
            theme: { color: '#0EA5E9' },
            handler: async (response: any) => {
              await handleVerifyPayment({
                orderId: orderRes.order.id,
                gatewayOrderId: response.razorpay_order_id,
                gatewayPaymentId: response.razorpay_payment_id,
                gatewaySignature: response.razorpay_signature,
              });
            },
            modal: {
              ondismiss: () => {
                setLoading(false);
              },
            },
          });
          rzp.open();
          return;
        }
      }

      // If simulated or script unavailable, switch to Interactive Simulator step
      setStep('SIMULATOR');
      setLoading(false);
    } catch (err: any) {
      setError(err.message || 'Failed to initiate payment order');
      setLoading(false);
    }
  };

  const handleVerifyPayment = async (verifyParams: {
    orderId: string;
    gatewayOrderId?: string;
    gatewayPaymentId: string;
    gatewaySignature?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const verifyRes = await paymentService.verifyPayment(verifyParams);
      setFulfilledInvoice(verifyRes.invoice);
      await refreshUser();
      setStep('SUCCESS');
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Payment verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSimulatedSuccess = () => {
    if (!createdOrder) return;
    const mockPaymentId = `pay_sim_${Date.now()}`;
    handleVerifyPayment({
      orderId: createdOrder.order.id,
      gatewayOrderId: createdOrder.gateway.gatewayOrderId,
      gatewayPaymentId: mockPaymentId,
      gatewaySignature: 'simulated_valid_signature',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5">
          <div className="flex items-center space-x-2">
            <Lock className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {step === 'SUCCESS' ? 'Payment Confirmed' : 'Secure Order Checkout'}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 text-slate-800 dark:text-slate-200 text-xs">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 'REVIEW' && (
            <>
              {/* Product Badge */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold text-sky-500 uppercase tracking-wider">
                    {isSubscription ? 'Subscription Plan' : 'Token Addon Pack'}
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {productName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Includes {tokenAllowance} with automated model routing
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    ₹{totalAmount.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-400">Total Incl. Taxes</div>
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="space-y-2 py-2 border-y border-slate-200 dark:border-white/10">
                <div className="flex justify-between text-slate-500">
                  <span>Taxable Subtotal</span>
                  <span>₹{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>GST (18% for Indian Software Services)</span>
                  <span>₹{gstAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-slate-900 dark:text-white pt-2 border-t border-slate-200/60 dark:border-white/5">
                  <span>Total Amount Due</span>
                  <span className="text-sky-500 font-mono text-base">₹{totalAmount.toLocaleString()}</span>
                </div>
              </div>

              {/* Optional GSTIN for Business Expense */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Business GSTIN (Optional — for tax invoice ITC claim)
                </label>
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="27AAAAA0000A1Z5"
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-sky-500/50"
                  />
                </div>
              </div>

              {/* Accepted Payment Methods Badges */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 space-y-2">
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Secured by Razorpay Payments</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 font-medium">
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10">UPI (GPay / PhonePe / Paytm)</span>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10">Credit / Debit Cards</span>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10">NetBanking</span>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10">Wallets</span>
                </div>
              </div>

              {/* CTA Action */}
              <button
                onClick={handleInitiateOrder}
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs flex items-center justify-center space-x-2 shadow-lg shadow-sky-500/20 hover:from-sky-600 hover:to-cyan-600 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting Payment Gateway...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Proceed to Pay ₹{totalAmount.toLocaleString()}</span>
                  </>
                )}
              </button>
            </>
          )}

          {step === 'SIMULATOR' && (
            <div className="space-y-4 py-2">
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-xs">
                  <Sparkles className="w-4 h-4" /> Sandbox Payment Simulator
                </div>
                <div className="text-[11px] text-amber-600/90 dark:text-amber-400">
                  Razorpay is currently running in test sandbox mode. You can simulate an instant approved transaction or failure below.
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Order Reference</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{createdOrder?.order?.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount Due</span>
                  <span className="font-bold text-sky-500">₹{totalAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Gateway Provider</span>
                  <span className="font-semibold">{createdOrder?.gateway?.provider}</span>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  onClick={handleSimulatedSuccess}
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center space-x-2 shadow-md hover:bg-emerald-700 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>Simulate Successful Payment (Authorize & Grant)</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    setError('Payment was declined by user or issuing bank');
                    setStep('REVIEW');
                  }}
                  className="w-full py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Simulate Failed / Cancelled Payment
                </button>
              </div>
            </div>
          )}

          {step === 'SUCCESS' && (
            <div className="space-y-5 text-center py-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center">
                <CheckCircle className="w-7 h-7" />
              </div>

              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Payment Succeeded!
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Your purchase has been verified and applied to your account.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-left space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Order ID:</span>
                  <span className="font-mono font-bold">{createdOrder?.order?.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Entitlement:</span>
                  <span className="font-bold text-emerald-500">{tokenAllowance}</span>
                </div>
                {fulfilledInvoice && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tax Invoice:</span>
                    <span className="font-mono text-sky-500">{fulfilledInvoice.invoiceNumber}</span>
                  </div>
                )}
              </div>

              <button
                onClick={() => {
                  onClose();
                  setStep('REVIEW');
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs shadow-md hover:from-sky-600 hover:to-cyan-600 transition-all cursor-pointer"
              >
                Return to Workspace
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
