import { Injectable, BadRequestException } from '@nestjs/common';
import { PaymentProviderAdapter } from './payment-provider.interface';
import { RazorpayAdapter } from './razorpay.adapter';
import { CashfreeAdapter } from './cashfree.adapter';
import { StripeAdapter } from './stripe.adapter';
import { PaymentProviderType } from '../payments.types';

@Injectable()
export class PaymentProviderFactory {
  constructor(
    private readonly razorpayAdapter: RazorpayAdapter,
    private readonly cashfreeAdapter: CashfreeAdapter,
    private readonly stripeAdapter: StripeAdapter,
  ) {}

  getDefaultProvider(): PaymentProviderType {
    const configured = (process.env.PAYMENT_DEFAULT_PROVIDER || 'RAZORPAY').toUpperCase() as PaymentProviderType;
    if (['RAZORPAY', 'CASHFREE', 'STRIPE'].includes(configured)) {
      return configured;
    }
    return 'RAZORPAY';
  }

  getAdapter(provider?: string): PaymentProviderAdapter {
    const target = (provider || this.getDefaultProvider()).toUpperCase();

    switch (target) {
      case 'RAZORPAY':
        return this.razorpayAdapter;
      case 'CASHFREE':
        return this.cashfreeAdapter;
      case 'STRIPE':
        return this.stripeAdapter;
      default:
        throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }
  }
}
