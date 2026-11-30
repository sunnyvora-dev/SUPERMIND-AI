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
export class CashfreeAdapter implements PaymentProviderAdapter {
  readonly providerName: PaymentProviderType = 'CASHFREE';
  private readonly logger = new Logger(CashfreeAdapter.name);

  private get appId(): string {
    return process.env.CASHFREE_APP_ID || '';
  }

  private get secretKey(): string {
    return process.env.CASHFREE_SECRET_KEY || '';
  }

  private get apiVersion(): string {
    return process.env.CASHFREE_API_VERSION || '2023-08-01';
  }

  private get isProduction(): boolean {
    return process.env.NODE_ENV === 'production' && !process.env.CASHFREE_SANDBOX;
  }

  private get baseUrl(): string {
    return this.isProduction
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  }

  private isSandboxSimulated(): boolean {
    return !this.appId || !this.secretKey || this.appId.includes('placeholder');
  }

  async createOrder(params: CreateGatewayOrderParams): Promise<GatewayOrderResult> {
    if (this.isSandboxSimulated()) {
      this.logger.log(`[SIMULATED SANDBOX] Generating Cashfree order for ${params.orderNumber}`);
      const mockOrderId = `cf_ord_${crypto.randomBytes(8).toString('hex')}`;
      const mockSessionId = `session_${crypto.randomBytes(16).toString('hex')}`;
      return {
        gatewayOrderId: mockOrderId,
        amount: params.amount,
        currency: params.currency || 'INR',
        paymentSessionId: mockSessionId,
        providerPayload: {
          simulated: true,
          payment_session_id: mockSessionId,
          order_id: mockOrderId,
        },
      };
    }

    try {
      const res = await fetch(`${this.baseUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': this.appId,
          'x-client-secret': this.secretKey,
          'x-api-version': this.apiVersion,
        },
        body: JSON.stringify({
          order_id: params.orderNumber,
          order_amount: params.amount,
          order_currency: params.currency || 'INR',
          customer_details: {
            customer_id: params.customer.id,
            customer_email: params.customer.email,
            customer_phone: params.customer.phone || '9999999999',
            customer_name: params.customer.name,
          },
          order_meta: {
            return_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/billing/success?order_id={order_id}`,
          },
          order_note: params.notes ? JSON.stringify(params.notes) : undefined,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Cashfree order creation error (${res.status}): ${errText}`);
      }

      const orderData = await res.json();
      return {
        gatewayOrderId: orderData.order_id,
        amount: orderData.order_amount,
        currency: orderData.order_currency,
        paymentSessionId: orderData.payment_session_id,
        providerPayload: orderData,
      };
    } catch (err: any) {
      this.logger.error(`Cashfree createOrder failed: ${err.message}`);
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
        currency: 'INR',
        paymentMethod: 'UPI',
        rawResponse: { simulated: true },
      };
    }

    try {
      const res = await fetch(`${this.baseUrl}/orders/${params.gatewayOrderId}/payments`, {
        headers: {
          'x-client-id': this.appId,
          'x-client-secret': this.secretKey,
          'x-api-version': this.apiVersion,
        },
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Cashfree payments fetch error: ${errText}`);
      }

      const payments: any[] = await res.json();
      const matched = payments.find((p) => p.cf_payment_id?.toString() === params.gatewayPaymentId) || payments[0];

      if (!matched) {
        return {
          verified: false,
          status: 'FAILED',
          gatewayPaymentId: params.gatewayPaymentId,
          amount: 0,
          currency: 'INR',
          errorMessage: 'Payment record not found for Cashfree order',
        };
      }

      const isSuccess = matched.payment_status === 'SUCCESS';
      return {
        verified: isSuccess,
        status: isSuccess ? 'SUCCESS' : 'FAILED',
        gatewayPaymentId: matched.cf_payment_id?.toString() || params.gatewayPaymentId,
        amount: matched.payment_amount,
        currency: matched.payment_currency,
        paymentMethod: matched.payment_group,
        rawResponse: matched,
      };
    } catch (err: any) {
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
    const signature = headers['x-webhook-signature'];
    const timestamp = headers['x-webhook-timestamp'];

    if (!this.isSandboxSimulated()) {
      if (!signature || !timestamp) {
        throw new Error('Missing Cashfree webhook signature headers');
      }

      const signatureData = timestamp + rawBody;
      const expectedSignature = crypto
        .createHmac('sha256', this.secretKey)
        .update(signatureData)
        .digest('base64');

      if (signature !== expectedSignature) {
        throw new Error('Invalid Cashfree webhook signature');
      }
    }

    const payload = JSON.parse(rawBody);
    const data = payload.data || {};
    const orderData = data.order || {};
    const paymentData = data.payment || {};

    let status: 'SUCCESS' | 'FAILED' | 'IGNORED' = 'IGNORED';
    if (paymentData.payment_status === 'SUCCESS') {
      status = 'SUCCESS';
    } else if (paymentData.payment_status === 'FAILED') {
      status = 'FAILED';
    }

    return {
      verified: true,
      eventId: headers['x-webhook-id'] || `cf_evt_${crypto.randomBytes(8).toString('hex')}`,
      eventType: payload.type || 'PAYMENT_STATUS_WEBHOOK',
      orderNumber: orderData.order_id,
      gatewayOrderId: orderData.order_id,
      gatewayPaymentId: paymentData.cf_payment_id?.toString(),
      status,
      amount: paymentData.payment_amount,
      currency: paymentData.payment_currency,
      paymentMethod: paymentData.payment_group,
      rawPayload: payload,
    };
  }

  async refundPayment(params: RefundGatewayPaymentParams): Promise<GatewayRefundResult> {
    if (this.isSandboxSimulated()) {
      return {
        refundId: `cf_rfnd_sim_${crypto.randomBytes(8).toString('hex')}`,
        status: 'COMPLETED',
        amount: params.amount,
        currency: params.currency || 'INR',
        rawResponse: { simulated: true },
      };
    }

    const refundId = `rfnd_${Date.now()}`;
    const res = await fetch(`${this.baseUrl}/orders/${params.gatewayPaymentId}/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': this.appId,
        'x-client-secret': this.secretKey,
        'x-api-version': this.apiVersion,
      },
      body: JSON.stringify({
        refund_amount: params.amount,
        refund_id: refundId,
        refund_note: params.reason || 'User refund request',
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Cashfree refund failed: ${errText}`);
    }

    const data = await res.json();
    return {
      refundId: data.cf_refund_id || refundId,
      status: data.refund_status === 'SUCCESS' ? 'COMPLETED' : 'PENDING',
      amount: data.refund_amount,
      currency: data.refund_currency,
      rawResponse: data,
    };
  }
}
