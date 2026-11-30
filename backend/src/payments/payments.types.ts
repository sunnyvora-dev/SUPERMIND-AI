export type PaymentProviderType = 'RAZORPAY' | 'CASHFREE' | 'STRIPE';

export type PaymentOrderType = 'SUBSCRIPTION' | 'CREDIT_PACK';

export type BillingCycle = 'MONTHLY' | 'ANNUAL';

export const TIER_TOKEN_LIMITS: Record<string, number> = {
  FREE_TRIAL: 100_000,
  STARTER: 500_000,
  PRO: 5_000_000,
  ENTERPRISE: 50_000_000,
};

export interface SubscriptionPlanDefinition {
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

export interface CreditPackDefinition {
  id: string;
  name: string;
  tokenAmount: number;
  priceInr: number;
  priceUsd: number;
  description: string;
  isPopular?: boolean;
}

export const SUBSCRIPTION_PLANS: Record<string, SubscriptionPlanDefinition> = {
  FREE_TRIAL: {
    id: 'FREE_TRIAL',
    name: 'Free Trial',
    tier: 'FREE_TRIAL',
    description: 'Explore multi-model reasoning and standard AI tools.',
    priceMonthlyInr: 0,
    priceAnnualInr: 0,
    priceMonthlyUsd: 0,
    priceAnnualUsd: 0,
    monthlyTokens: 100_000,
    features: [
      'Standard AI Router',
      'Access to 5 Core Models',
      '100k Monthly Tokens',
      'Community Support',
    ],
  },
  STARTER: {
    id: 'STARTER',
    name: 'Starter Tier',
    tier: 'STARTER',
    description: 'Perfect for individual developers and power users.',
    priceMonthlyInr: 799,
    priceAnnualInr: 7990,
    priceMonthlyUsd: 9,
    priceAnnualUsd: 90,
    monthlyTokens: 500_000,
    features: [
      'Smart Supervisor Routing',
      'Access to All Standard LLMs',
      '500,000 Monthly Tokens',
      'Document RAG (Up to 25MB)',
      'Standard Latency SLA',
    ],
  },
  PRO: {
    id: 'PRO',
    name: 'Pro Intelligence',
    tier: 'PRO',
    description: 'For demanding workflows needing consensus reasoning.',
    priceMonthlyInr: 2499,
    priceAnnualInr: 24990,
    priceMonthlyUsd: 29,
    priceAnnualUsd: 290,
    monthlyTokens: 5_000_000,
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
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: 'Enterprise SLA',
    tier: 'ENTERPRISE',
    description: 'High-throughput cluster with dedicated latency guarantees.',
    priceMonthlyInr: 7999,
    priceAnnualInr: 79990,
    priceMonthlyUsd: 99,
    priceAnnualUsd: 990,
    monthlyTokens: 50_000_000,
    features: [
      'Dedicated Model Routing Priority',
      '50,000,000 Monthly Tokens',
      'Custom Supervisor Orchestration Rules',
      'Shared Team Workspaces',
      '99.9% Uptime Guarantee & 24/7 Support',
      'Custom Model Fine-Tuning Integration',
    ],
  },
};

export const CREDIT_PACKS: Record<string, CreditPackDefinition> = {
  PACK_100K: {
    id: 'PACK_100K',
    name: '100k Token Booster',
    tokenAmount: 100_000,
    priceInr: 299,
    priceUsd: 3.99,
    description: 'Quick top-up for active conversations and short tasks.',
  },
  PACK_500K: {
    id: 'PACK_500K',
    name: '500k Token Power Pack',
    tokenAmount: 500_000,
    priceInr: 1199,
    priceUsd: 14.99,
    description: 'Ideal boost for heavy research and code generation sessions.',
    isPopular: true,
  },
  PACK_2M: {
    id: 'PACK_2M',
    name: '2M Token Ultra Pack',
    tokenAmount: 2_000_000,
    priceInr: 3999,
    priceUsd: 49.99,
    description: 'Deep document synthesis, multiple image generations & RAG indexing.',
  },
  PACK_10M: {
    id: 'PACK_10M',
    name: '10M Token Enterprise Pack',
    tokenAmount: 10_000_000,
    priceInr: 14999,
    priceUsd: 189.99,
    description: 'Maximum volume for production pipelines and team workloads.',
  },
};
