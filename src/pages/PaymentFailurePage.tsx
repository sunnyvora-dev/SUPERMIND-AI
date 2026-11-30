import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { XCircle, RefreshCw, ArrowLeft, LifeBuoy } from 'lucide-react';

export const PaymentFailurePage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const reason = params.get('reason') || 'The payment was interrupted, declined by the bank, or cancelled by the user.';

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md liquid-glass-card rounded-2xl p-8 text-center space-y-6 shadow-2xl">
        <div className="mx-auto w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center animate-in zoom-in-75 duration-300">
          <XCircle className="w-9 h-9" />
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Payment Incomplete
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            We could not complete your transaction. No charges have been made to your account.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 text-left">
          <div className="font-semibold mb-0.5">Gateway Notice:</div>
          <div>{reason}</div>
        </div>

        <div className="space-y-2 pt-2">
          <button
            onClick={() => navigate('/billing')}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs flex items-center justify-center space-x-2 shadow-lg shadow-sky-500/20 hover:from-sky-600 hover:to-cyan-600 active:scale-[0.99] transition-all cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Try Again in Billing Hub</span>
          </button>

          <button
            onClick={() => navigate('/help')}
            className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            <span>Contact Payment Support</span>
          </button>
        </div>
      </div>
    </div>
  );
};
