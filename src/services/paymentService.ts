import { API_CONFIG } from './apiConfig';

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

export const DEFAULT_PLANS: PlanItem[] = [
  {
    id: 'FREE_TRIAL',
    name: 'Free Trial',
    tier: 'FREE_TRIAL',
    description: 'Explore multi-model reasoning and standard AI tools.',
    priceMonthlyInr: 0,
    priceAnnualInr: 0,
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    monthlyTokens: 100000,
    features: [
      'Standard AI Router',
      'Access to 5 Core Models',
      '100k Monthly Tokens',
      'Community Support',
    ],
  },
  {
    id: 'STARTER',
    name: 'Starter Tier',
    tier: 'STARTER',
    description: 'Perfect for individual developers and power users.',
    priceMonthlyInr: 799,
    priceAnnualInr: 7990,
    priceMonthlyUsd: 9,
    priceAnnualUsd: 90,
    monthlyTokens: 500000,
    features: [
      'Smart Supervisor Routing',
      'Access to All Standard LLMs',
      '500,000 Monthly Tokens',
      'Document RAG (Up to 25MB)',
      'Standard Latency SLA',
    ],
  },
  {
    id: 'PRO',
    name: 'Pro Intelligence',
    tier: 'PRO',
    description: 'For demanding workflows needing consensus reasoning.',
    priceMonthlyInr: 2499,
    priceAnnualInr: 24990,
    priceMonthlyUsd: 29,
    priceAnnualUsd: 290,
    monthlyTokens: 5000000,
    isPopular: true,
    features: [
      'Multi-Model Consensus Engine',
      'Claude 3.7 Sonnet & GPT-4o Access',
      '5,000,000 Monthly Tokens',
      'Unlimited Document RAG & Image Studio',
      'Priority Dispatch SLA',
      'Custom System Prompts',
    ],
  },
  {
    id: 'ENTERPRISE',
    name: 'Enterprise SLA',
    tier: 'ENTERPRISE',
    description: 'High-throughput cluster with dedicated latency guarantees.',
    priceMonthlyInr: 7999,
    priceAnnualInr: 79990,
    priceMonthlyUsd: 99,
    priceAnnualUsd: 990,
    monthlyTokens: 50000000,
    features: [
      'Dedicated Model Routing Priority',
      '50,000,000 Monthly Tokens',
      'Custom Supervisor Orchestration Rules',
      'Shared Team Workspaces',
      '99.9% Uptime Guarantee & 24/7 Support',
      'Custom Model Fine-Tuning Integration',
    ],
  },
];

export const DEFAULT_CREDIT_PACKS: CreditPackItem[] = [
  {
    id: 'PACK_100K',
    name: '100k Token Booster',
    tokenAmount: 100000,
    priceInr: 299,
    priceUsd: 3.99,
    description: 'Quick top-up for active conversations and short tasks.',
  },
  {
    id: 'PACK_500K',
    name: '500k Token Power Pack',
    tokenAmount: 500000,
    priceInr: 1199,
    priceUsd: 14.99,
    description: 'Ideal boost for heavy research and code generation sessions.',
    isPopular: true,
  },
  {
    id: 'PACK_2M',
    name: '2M Token Ultra Pack',
    tokenAmount: 2000000,
    priceInr: 3999,
    priceUsd: 49.99,
    description: 'Deep document synthesis, multiple image generations & RAG indexing.',
  },
  {
    id: 'PACK_10M',
    name: '10M Token Enterprise Pack',
    tokenAmount: 10000000,
    priceInr: 14999,
    priceUsd: 189.99,
    description: 'Maximum volume for production pipelines and team workloads.',
  },
];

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
    try {
      const res = await fetch(`${API_CONFIG.BASE_URL}/payments/plans`);
      if (!res.ok) throw new Error('Failed to load plans');
      return res.json();
    } catch {
      return {
        plans: DEFAULT_PLANS,
        creditPacks: DEFAULT_CREDIT_PACKS,
        defaultProvider: 'RAZORPAY',
        currency: 'INR',
        taxRatePercent: 18,
        business: {
          name: 'SuperMind AI Technologies Pvt Ltd',
          gstin: '27AABCS1429B1Z',
          sacCode: '998313',
        },
      };
    }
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
    const res = await fetch(`${API_CONFIG.BASE_URL}/payments/orders/create`, {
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
    const res = await fetch(`${API_CONFIG.BASE_URL}/payments/verify`, {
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
    const res = await fetch(`${API_CONFIG.BASE_URL}/payments/me`, {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load billing overview');
    return res.json();
  }

  async getMyInvoices(): Promise<InvoiceDetail[]> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/payments/invoices`, {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load invoices');
    return res.json();
  }

  async getInvoiceById(id: string): Promise<InvoiceDetail> {
    const res = await fetch(`${API_CONFIG.BASE_URL}/payments/invoices/${id}`, {
      headers: this.getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to load invoice details');
    return res.json();
  }

  async cancelSubscription() {
    const res = await fetch(`${API_CONFIG.BASE_URL}/payments/subscription/cancel`, {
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
