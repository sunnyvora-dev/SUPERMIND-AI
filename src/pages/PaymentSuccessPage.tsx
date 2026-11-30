import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, ArrowRight, FileText, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const PaymentSuccessPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { refreshUser } = useAuth();

  const orderId = params.get('order_id') || params.get('orderId');

  useEffect(() => {
    refreshUser();
  }, []);

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md liquid-glass-card rounded-2xl p-8 text-center space-y-6 shadow-2xl">
        <div className="mx-auto w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center animate-in zoom-in-75 duration-300">
          <CheckCircle className="w-9 h-9" />
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Payment Verified & Approved
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your transaction has been securely processed. Your subscription benefits and token allocations are now active.
          </p>
        </div>

        {orderId && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 text-xs text-slate-600 dark:text-slate-300 flex justify-between items-center">
            <span className="text-slate-400">Gateway Order ID</span>
            <span className="font-mono font-bold">{orderId}</span>
          </div>
        )}

        <div className="space-y-2 pt-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs flex items-center justify-center space-x-2 shadow-lg shadow-sky-500/20 hover:from-sky-600 hover:to-cyan-600 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span>Launch Dashboard & Chat</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => navigate('/billing')}
            className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>View Invoices & Billing Hub</span>
          </button>
        </div>
      </div>
    </div>
  );
};
