import { PaymentProviderType } from '../payments.types';

export interface CreateGatewayOrderParams {
  orderNumber: string;
  amount: number; // in currency units (e.g. 799.00)
  currency: string; // 'INR', 'USD'
  customer: {
    id: string;
    name: string;
    email: string;
    phone?: string;
  };
  notes?: Record<string, string>;
}

export interface GatewayOrderResult {
  gatewayOrderId: string;
  amount: number;
  currency: string;
  keyId?: string;
  paymentSessionId?: string; // For Cashfree
  clientSecret?: string; // For Stripe
  providerPayload?: any;
}

export interface VerifyGatewayPaymentParams {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature?: string;
}

export interface GatewayPaymentVerificationResult {
  verified: boolean;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  gatewayPaymentId: string;
  amount: number;
  currency: string;
  paymentMethod?: string;
  errorMessage?: string;
  rawResponse?: any;
}

export interface WebhookVerificationResult {
  verified: boolean;
  eventId: string;
  eventType: string;
  orderNumber?: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  status: 'SUCCESS' | 'FAILED' | 'IGNORED';
  amount?: number;
  currency?: string;
  paymentMethod?: string;
  rawPayload: any;
}

export interface RefundGatewayPaymentParams {
  gatewayPaymentId: string;
  amount: number;
  currency: string;
  reason?: string;
}

export interface GatewayRefundResult {
  refundId: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
  amount: number;
  currency: string;
  rawResponse?: any;
}

export interface PaymentProviderAdapter {
  readonly providerName: PaymentProviderType;
  createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult>;
  verifyPayment(params: VerifyGatewayPaymentParams): Promise<GatewayPaymentVerificationResult>;
  processWebhook(headers: Record<string, string>, rawBody: string): Promise<WebhookVerificationResult>;
  refundPayment(params: RefundGatewayPaymentParams): Promise<GatewayRefundResult>;
}
