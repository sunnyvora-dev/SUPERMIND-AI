import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaymentProviderFactory } from './adapters/payment-provider.factory';
import { RazorpayAdapter } from './adapters/razorpay.adapter';
import { CashfreeAdapter } from './adapters/cashfree.adapter';
import { StripeAdapter } from './adapters/stripe.adapter';

@Module({
  imports: [DatabaseModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaymentProviderFactory,
    RazorpayAdapter,
    CashfreeAdapter,
    StripeAdapter,
  ],
  exports: [PaymentsService, PaymentProviderFactory],
})
export class PaymentsModule {}
