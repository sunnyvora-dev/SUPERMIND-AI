import React from 'react';
import { X, Printer, CheckCircle, ShieldCheck, FileText } from 'lucide-react';
import { InvoiceDetail } from '../../services/paymentService';

interface InvoiceModalProps {
  invoice: InvoiceDetail | null;
  isOpen: boolean;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ invoice, isOpen, onClose }) => {
  if (!isOpen || !invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const formattedDate = new Date(invoice.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0B0F17] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5">
          <div className="flex items-center space-x-2">
            <FileText className="w-5 h-5 text-sky-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Tax Invoice — {invoice.invoiceNumber}
            </h3>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Invoice Printable Sheet */}
        <div id="printable-invoice" className="p-6 sm:p-8 overflow-y-auto space-y-6 text-slate-800 dark:text-slate-200 text-xs">
          {/* Top Row: Business vs Invoice Meta */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 pb-6 border-b border-slate-200 dark:border-white/10">
            <div>
              <div className="flex items-center space-x-2 mb-1">
                <div className="h-6 w-6 rounded-md bg-gradient-to-r from-sky-500 to-cyan-500 text-white font-bold text-xs flex items-center justify-center">
                  S
                </div>
                <span className="font-bold text-base text-slate-900 dark:text-white">
                  {invoice.businessName}
                </span>
              </div>
              <div className="text-slate-500 dark:text-slate-400 text-[11px] space-y-0.5">
                <div>GSTIN: <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{invoice.businessGstin}</span></div>
                <div>HSN / SAC Code: 998313 (IT & SaaS Services)</div>
                <div>Bengaluru, Karnataka, India</div>
                <div>support@supermind.ai</div>
              </div>
            </div>

            <div className="sm:text-right space-y-1">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                invoice.status === 'PAID'
                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
              }`}>
                <CheckCircle className="w-3 h-3" /> {invoice.status}
              </span>
              <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-1">
                {invoice.invoiceNumber}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Date: {formattedDate}</div>
            </div>
          </div>

          {/* Billed To */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-slate-200 dark:border-white/10">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Billed To</div>
              <div className="font-bold text-slate-900 dark:text-white">{invoice.customerName}</div>
              <div className="text-slate-500 dark:text-slate-400">{invoice.customerEmail}</div>
              {invoice.customerGstin && (
                <div className="text-slate-500 dark:text-slate-400">Customer GSTIN: {invoice.customerGstin}</div>
              )}
            </div>
            <div className="sm:text-right">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Payment Reference</div>
              <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {invoice.order?.orderNumber || 'Digital Gateway'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">{invoice.notes}</div>
            </div>
          </div>

          {/* Line Items Table */}
          <div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] text-slate-500 uppercase">
                  <th className="py-2.5 font-bold">Item Description</th>
                  <th className="py-2.5 font-bold text-center">SAC Code</th>
                  <th className="py-2.5 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                <tr>
                  <td className="py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {invoice.order?.type === 'SUBSCRIPTION'
                        ? `SuperMind AI — ${invoice.order.planId} Subscription`
                        : `SuperMind AI — ${invoice.order?.creditAmount?.toLocaleString()} Token Pack`}
                    </div>
                    <div className="text-[11px] text-slate-500">Autonomous LLM Orchestration & Supervisor Quota</div>
                  </td>
                  <td className="py-3 text-center font-mono text-[11px] text-slate-500">998313</td>
                  <td className="py-3 text-right font-semibold">
                    {invoice.currency === 'INR' ? '₹' : '$'}{invoice.subtotal.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Totals Breakdown */}
          <div className="flex justify-end pt-2">
            <div className="w-full sm:w-64 space-y-2 border-t border-slate-200 dark:border-white/10 pt-4">
              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>Taxable Subtotal</span>
                <span>{invoice.currency === 'INR' ? '₹' : '$'}{invoice.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>IGST / CGST+SGST (18%)</span>
                <span>{invoice.currency === 'INR' ? '₹' : '$'}{invoice.taxAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-slate-900 dark:text-white border-t border-slate-200 dark:border-white/10 pt-2">
                <span>Total Amount Paid</span>
                <span className="text-sky-500">{invoice.currency === 'INR' ? '₹' : '$'}{invoice.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Footer Legal Note */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 flex items-start space-x-3 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              This is a computer-generated tax invoice issued in accordance with Rule 46 of the CGST Rules, 2017. No physical signature is required. All digital subscription fees are non-refundable except where mandated by applicable law.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
