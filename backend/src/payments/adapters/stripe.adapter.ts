import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  PaymentProviderAdapter,
  CreateGatewayOrderParams,
  GatewayOrderResult,
  VerifyGatewayPaymentParams,
  GatewayPaymentVerificationResult,
  WebhookVerificationResult,
  RefundGatewayPaymentParams,
  GatewayRefundResult,
} from './payment-provider.interface';
import { PaymentProviderType } from '../payments.types';

@Injectable()
export class StripeAdapter implements PaymentProviderAdapter {
  readonly providerName: PaymentProviderType = 'STRIPE';
  private readonly logger = new Logger(StripeAdapter.name);

  private get secretKey(): string {
    return process.env.STRIPE_SECRET_KEY || '';
  }

  private get webhookSecret(): string {
    return process.env.STRIPE_WEBHOOK_SECRET || '';
  }

  private isSandboxSimulated(): boolean {
    return !this.secretKey || this.secretKey.includes('placeholder');
  }

  async createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult> {
    const amountInCents = Math.round(params.amount * 100);

    if (this.isSandboxSimulated()) {
      this.logger.log(`[SIMULATED SANDBOX] Generating Stripe PaymentIntent for ${params.orderNumber}`);
      const mockPiId = `pi_sim_${crypto.randomBytes(8).toString('hex')}`;
      const mockClientSecret = `${mockPiId}_secret_${crypto.randomBytes(12).toString('hex')}`;
      return {
        gatewayOrderId: mockPiId,
        amount: params.amount,
        currency: params.currency || 'USD',
        clientSecret: mockClientSecret,
        providerPayload: {
          simulated: true,
          client_secret: mockClientSecret,
        },
      };
    }

    try {
      const body = new URLSearchParams();
      body.append('amount', amountInCents.toString());
      body.append('currency', (params.currency || 'usd').toLowerCase());
      body.append('metadata[orderNumber]', params.orderNumber);
      body.append('metadata[customerId]', params.customer.id);
      body.append('receipt_email', params.customer.email);

      const res = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Stripe PaymentIntent error (${res.status}): ${errText}`);
      }

      const pi = await res.json();
      return {
        gatewayOrderId: pi.id,
        amount: pi.amount / 100,
        currency: pi.currency.toUpperCase(),
        clientSecret: pi.client_secret,
        providerPayload: pi,
      };
    } catch (err: any) {
      this.logger.error(`Stripe createOrder error: ${err.message}`);
      throw err;
    }
  }

  async verifyPayment(params: VerifyGatewayPaymentParams): Promise<GatewayPaymentVerificationResult> {
    if (this.isSandboxSimulated()) {
      return {
        verified: true,
        status: 'SUCCESS',
        gatewayPaymentId: params.gatewayPaymentId,
        amount: 0,
        currency: 'USD',
        paymentMethod: 'CARD',
        rawResponse: { simulated: true },
      };
    }

    try {
      const res = await fetch(`https://api.stripe.com/v1/payment_intents/${params.gatewayOrderId}`, {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Stripe verify error: ${err}`);
      }

      const pi = await res.json();
      const isSucceeded = pi.status === 'succeeded';

      return {
        verified: isSucceeded,
        status: isSucceeded ? 'SUCCESS' : 'PENDING',
        gatewayPaymentId: pi.latest_charge || pi.id,
        amount: pi.amount / 100,
        currency: pi.currency.toUpperCase(),
        paymentMethod: pi.payment_method_types?.[0] || 'card',
        rawResponse: pi,
      };
    } catch (err: any) {
      return {
        verified: false,
        status: 'FAILED',
        gatewayPaymentId: params.gatewayPaymentId,
        amount: 0,
        currency: 'USD',
        errorMessage: err.message,
      };
    }
  }

  async processWebhook(headers: Record<string, string>, rawBody: string): Promise<WebhookVerificationResult> {
    const signature = headers['stripe-signature'];

    if (!this.isSandboxSimulated()) {
      if (!signature) {
        throw new Error('Missing stripe-signature header');
      }

      const items = signature.split(',').reduce((acc, part) => {
        const [k, v] = part.split('=');
        acc[k.trim()] = v?.trim();
        return acc;
      }, {} as Record<string, string>);

      const timestamp = items['t'];
      const v1Sig = items['v1'];

      if (!timestamp || !v1Sig) {
        throw new Error('Invalid stripe-signature format');
      }

      const payload = `${timestamp}.${rawBody}`;
      const expectedSig = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(payload)
        .digest('hex');

      if (v1Sig !== expectedSig) {
        throw new Error('Stripe webhook signature mismatch');
      }
    }

    const event = JSON.parse(rawBody);
    const eventType = event.type;
    const obj = event.data?.object || {};

    let status: 'SUCCESS' | 'FAILED' | 'IGNORED' = 'IGNORED';
    if (eventType === 'payment_intent.succeeded' || eventType === 'charge.succeeded') {
      status = 'SUCCESS';
    } else if (eventType === 'payment_intent.payment_failed') {
      status = 'FAILED';
    }

    return {
      verified: true,
      eventId: event.id || `str_evt_${crypto.randomBytes(8).toString('hex')}`,
      eventType,
      orderNumber: obj.metadata?.orderNumber,
      gatewayOrderId: obj.id,
      gatewayPaymentId: obj.latest_charge || obj.id,
      status,
      amount: obj.amount ? obj.amount / 100 : undefined,
      currency: obj.currency?.toUpperCase(),
      paymentMethod: obj.payment_method_types?.[0] || 'card',
      rawPayload: event,
    };
  }

  async refundPayment(params: RefundGatewayPaymentParams): Promise<GatewayRefundResult> {
    if (this.isSandboxSimulated()) {
      return {
        refundId: `re_sim_${crypto.randomBytes(8).toString('hex')}`,
        status: 'COMPLETED',
        amount: params.amount,
        currency: params.currency || 'USD',
        rawResponse: { simulated: true },
      };
    }

    const body = new URLSearchParams();
    body.append('payment_intent', params.gatewayPaymentId);
    body.append('amount', Math.round(params.amount * 100).toString());
    if (params.reason) {
      body.append('reason', 'requested_by_customer');
    }

    const res = await fetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Stripe refund error: ${err}`);
    }

    const refund = await res.json();
    return {
      refundId: refund.id,
      status: refund.status === 'succeeded' ? 'COMPLETED' : 'PENDING',
      amount: refund.amount / 100,
      currency: refund.currency.toUpperCase(),
      rawResponse: refund,
    };
  }
}
