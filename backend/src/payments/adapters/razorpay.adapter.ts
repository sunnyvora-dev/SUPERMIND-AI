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
export class RazorpayAdapter implements PaymentProviderAdapter {
  readonly providerName: PaymentProviderType = 'RAZORPAY';
  private readonly logger = new Logger(RazorpayAdapter.name);

  private get keyId(): string {
    return process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder_key';
  }

  private get keySecret(): string {
    return process.env.RAZORPAY_KEY_SECRET || 'placeholder_secret_key';
  }

  private get webhookSecret(): string {
    return process.env.RAZORPAY_WEBHOOK_SECRET || 'placeholder_webhook_secret';
  }

  private isSandboxSimulated(): boolean {
    return (
      !process.env.RAZORPAY_KEY_ID ||
      process.env.RAZORPAY_KEY_ID.includes('placeholder') ||
      process.env.RAZORPAY_KEY_SECRET === 'placeholder_secret_key'
    );
  }

  async createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult> {
    const amountInSubunits = Math.round(params.amount * 100); // INR paise

    if (this.isSandboxSimulated()) {
      this.logger.log(`[SIMULATED SANDBOX] Generating Razorpay order for ${params.orderNumber} (₹${params.amount})`);
      const mockOrderId = `order_sim_${crypto.randomBytes(8).toString('hex')}`;
      return {
        gatewayOrderId: mockOrderId,
        amount: params.amount,
        currency: params.currency || 'INR',
        keyId: this.keyId,
        providerPayload: {
          simulated: true,
          currency: params.currency || 'INR',
          amountInSubunits,
          name: 'SuperMind AI',
          description: `Order ${params.orderNumber}`,
          notes: params.notes,
        },
      };
    }

    try {
      const basicAuth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${basicAuth}`,
        },
        body: JSON.stringify({
          amount: amountInSubunits,
          currency: params.currency || 'INR',
          receipt: params.orderNumber,
          notes: params.notes || {},
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Razorpay order API error (${response.status}): ${errorText}`);
      }

      const orderData = await response.json();
      return {
        gatewayOrderId: orderData.id,
        amount: params.amount,
        currency: params.currency || 'INR',
        keyId: this.keyId,
        providerPayload: orderData,
      };
    } catch (err: any) {
      this.logger.error(`Razorpay createOrder failed: ${err.message}`);
      throw err;
    }
  }

  async verifyPayment(params: VerifyGatewayPaymentParams): Promise<GatewayPaymentVerificationResult> {
    if (this.isSandboxSimulated()) {
      this.logger.log(`[SIMULATED SANDBOX] Verifying simulated payment ${params.gatewayPaymentId}`);
      return {
        verified: true,
        status: 'SUCCESS',
        gatewayPaymentId: params.gatewayPaymentId,
        amount: 0,
        currency: 'INR',
        paymentMethod: 'UPI',
        rawResponse: { simulated: true, verifiedAt: new Date().toISOString() },
      };
    }

    try {
      if (!params.gatewaySignature) {
        return {
          verified: false,
          status: 'FAILED',
          gatewayPaymentId: params.gatewayPaymentId,
          amount: 0,
          currency: 'INR',
          errorMessage: 'Missing signature for Razorpay payment verification',
        };
      }

      const payload = `${params.gatewayOrderId}|${params.gatewayPaymentId}`;
      const expectedSignature = crypto
        .createHmac('sha256', this.keySecret)
        .update(payload)
        .digest('hex');

      const isMatch = crypto.timingSafeEqual(
        Buffer.from(params.gatewaySignature),
        Buffer.from(expectedSignature),
      );

      if (!isMatch) {
        return {
          verified: false,
          status: 'FAILED',
          gatewayPaymentId: params.gatewayPaymentId,
          amount: 0,
          currency: 'INR',
          errorMessage: 'Cryptographic signature mismatch for Razorpay order verification',
        };
      }

      // Fetch payment details from Razorpay to verify captured status & amount
      const basicAuth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const res = await fetch(`https://api.razorpay.com/v1/payments/${params.gatewayPaymentId}`, {
        headers: { Authorization: `Basic ${basicAuth}` },
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Failed to fetch payment details: ${errText}`);
      }

      const paymentData = await res.json();
      const isCaptured = paymentData.status === 'captured';

      return {
        verified: isCaptured,
        status: isCaptured ? 'SUCCESS' : 'PENDING',
        gatewayPaymentId: paymentData.id,
        amount: paymentData.amount / 100,
        currency: paymentData.currency,
        paymentMethod: paymentData.method,
        rawResponse: paymentData,
      };
    } catch (err: any) {
      this.logger.error(`Razorpay verifyPayment error: ${err.message}`);
      return {
        verified: false,
        status: 'FAILED',
        gatewayPaymentId: params.gatewayPaymentId,
        amount: 0,
        currency: 'INR',
        errorMessage: err.message,
      };
    }
  }

  async processWebhook(headers: Record<string, string>, rawBody: string): Promise<WebhookVerificationResult> {
    const signature = headers['x-razorpay-signature'];

    if (!signature) {
      throw new Error('Missing x-razorpay-signature in webhook headers');
    }

    if (!this.isSandboxSimulated()) {
      const expectedSignature = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(rawBody)
        .digest('hex');

      const isMatch = crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature),
      );

      if (!isMatch) {
        throw new Error('Invalid Razorpay webhook signature');
      }
    }

    const payload = JSON.parse(rawBody);
    const eventType = payload.event;
    const paymentEntity = payload.payload?.payment?.entity;
    const orderEntity = payload.payload?.order?.entity;

    let status: 'SUCCESS' | 'FAILED' | 'IGNORED' = 'IGNORED';
    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      status = 'SUCCESS';
    } else if (eventType === 'payment.failed') {
      status = 'FAILED';
    }

    return {
      verified: true,
      eventId: payload.event_id || `evt_${crypto.randomBytes(8).toString('hex')}`,
      eventType,
      orderNumber: orderEntity?.receipt || paymentEntity?.notes?.orderNumber,
      gatewayOrderId: orderEntity?.id || paymentEntity?.order_id,
      gatewayPaymentId: paymentEntity?.id,
      status,
      amount: paymentEntity?.amount ? paymentEntity.amount / 100 : undefined,
      currency: paymentEntity?.currency,
      paymentMethod: paymentEntity?.method,
      rawPayload: payload,
    };
  }

  async refundPayment(params: RefundGatewayPaymentParams): Promise<GatewayRefundResult> {
    if (this.isSandboxSimulated()) {
      this.logger.log(`[SIMULATED SANDBOX] Initiating simulated refund for ${params.gatewayPaymentId}`);
      return {
        refundId: `rfnd_sim_${crypto.randomBytes(8).toString('hex')}`,
        status: 'COMPLETED',
        amount: params.amount,
        currency: params.currency || 'INR',
        rawResponse: { simulated: true, refundedAt: new Date().toISOString() },
      };
    }

    try {
      const basicAuth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const amountInSubunits = Math.round(params.amount * 100);

      const res = await fetch(`https://api.razorpay.com/v1/payments/${params.gatewayPaymentId}/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${basicAuth}`,
        },
        body: JSON.stringify({
          amount: amountInSubunits,
          notes: { reason: params.reason || 'Customer requested refund' },
        }),
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Razorpay refund failed (${res.status}): ${errorText}`);
      }

      const refundData = await res.json();
      return {
        refundId: refundData.id,
        status: refundData.status === 'processed' ? 'COMPLETED' : 'PENDING',
        amount: refundData.amount / 100,
        currency: refundData.currency,
        rawResponse: refundData,
      };
    } catch (err: any) {
      this.logger.error(`Razorpay refund error: ${err.message}`);
      throw err;
    }
  }
}
