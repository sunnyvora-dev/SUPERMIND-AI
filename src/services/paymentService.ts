export interface PlanItem {
  id: string;
  name: string;
  tier: string;
  description: string;
  priceMonthlyInr: number;
  priceAnnualInr: number;
  priceMonthlyUsd: number;
  priceAnnualUsd: number;
  monthlyTokens: number;
  features: string[];
  isPopular?: boolean;
}

export interface CreditPackItem {
  id: string;
  name: string;
  tokenAmount: number;
  priceInr: number;
  priceUsd: number;
  description: string;
  isPopular?: boolean;
}

export interface PlansResponse {
  plans: PlanItem[];
  creditPacks: CreditPackItem[];
  defaultProvider: string;
  currency: string;
  taxRatePercent: number;
  business: {
    name: string;
    gstin: string;
    sacCode: string;
  };
}

export interface BillingOverviewResponse {
  tier: string;
  planName: string;
  planMonthlyTokens: number;
  tokensUsed: number;
  creditWallet: {
    balance: number;
    lifetimePurchased: number;
    lifetimeUsed: number;
  };
  subscription: {
    status: string;
    billingCycle: string;
    currentPeriodStart: string;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    provider: string;
    type: string;
    planId: string | null;
    creditAmount: number | null;
    amount: number;
    currency: string;
    status: string;
    createdAt: string;
    invoice?: {
      id: string;
      invoiceNumber: string;
    };
  }>;
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    orderId: string;
    totalAmount: number;
    currency: string;
    status: string;
    createdAt: string;
  }>;
}

export interface InvoiceDetail {
  id: string;
  invoiceNumber: string;
  orderId: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerGstin?: string;
  businessName: string;
  businessGstin: string;
  subtotal: number;
  taxAmount: number;
  taxRatePercent: number;
  totalAmount: number;
  currency: string;
  status: string;
  notes?: string;
  createdAt: string;
  order?: {
    orderNumber: string;
    type: string;
    planId: string | null;
    creditAmount: number | null;
  };
}

class PaymentService {
  private getAuthHeaders() {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  async getPlans(): Promise<PlansResponse> {
    const res = await fetch('/api/payments/plans');
    if (!res.ok) throw new Error('Failed to load plans');
    return res.json();
  }

  async createOrder(data: {
    type: 'SUBSCRIPTION' | 'CREDIT_PACK';
    planId?: string;
    creditPackId?: string;
    billingCycle?: 'MONTHLY' | 'ANNUAL';
    currency?: string;
    provider?: string;
    idempotencyKey?: string;
  }) {
    const res = await fetch('/api/payments/orders/create', {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to create payment order');
    }
    return res.json();
  }

  async verifyPayment(data: {
    orderId: string;
    gatewayOrderId?: string;
    gatewayPaymentId: string;
    gatewaySignature?: string;
    provider?: string;
  }) {
    const res = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Payment verification failed');
    }
    return res.json();
  }

  async getMyBilling(): Promise<BillingOverviewResponse> {
    const res = await fetch('/api/payments/me', {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load billing overview');
    return res.json();
  }

  async getMyInvoices(): Promise<InvoiceDetail[]> {
    const res = await fetch('/api/payments/invoices', {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load invoices');
    return res.json();
  }

  async getInvoiceById(id: string): Promise<InvoiceDetail> {
    const res = await fetch(`/api/payments/invoices/${id}`, {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load invoice details');
    return res.json();
  }

  async cancelSubscription() {
    const res = await fetch('/api/payments/subscription/cancel', {
      method: 'POST',
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to cancel subscription');
    }
    return res.json();
  }

  // Dynamically load Razorpay SDK script if not present
  async loadRazorpayScript(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if ((window as any).Razorpay) return true;

    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }
}

export const paymentService = new PaymentService();
