import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../database/prisma.service';
import { PaymentProviderFactory } from './adapters/payment-provider.factory';
import {
  SUBSCRIPTION_PLANS,
  CREDIT_PACKS,
  PaymentProviderType,
  PaymentOrderType,
  BillingCycle,
} from './payments.types';

export interface CreateOrderDto {
  type: PaymentOrderType;
  planId?: string;
  creditPackId?: string;
  billingCycle?: BillingCycle;
  currency?: string;
  provider?: PaymentProviderType;
  idempotencyKey?: string;
  customerPhone?: string;
}

export interface VerifyPaymentDto {
  orderId: string;
  gatewayOrderId?: string;
  gatewayPaymentId: string;
  gatewaySignature?: string;
  provider?: PaymentProviderType;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerFactory: PaymentProviderFactory,
  ) {}

  // -------------------------------------------------------------
  // 1. PUBLIC PLAN CATALOG
  // -------------------------------------------------------------
  getPlans() {
    return {
      plans: Object.values(SUBSCRIPTION_PLANS),
      creditPacks: Object.values(CREDIT_PACKS),
      defaultProvider: this.providerFactory.getDefaultProvider(),
      currency: process.env.PAYMENT_CURRENCY || 'INR',
      taxRatePercent: 18.0, // Indian GST for digital services
      business: {
        name: 'SuperMind AI Technologies Pvt Ltd',
        gstin: '27AABCS1429B1Z',
        sacCode: '998313',
      },
    };
  }

  // -------------------------------------------------------------
  // 2. CREATE PAYMENT ORDER
  // -------------------------------------------------------------
  async createOrder(
    user: { id: string; email: string; name?: string },
    dto: CreateOrderDto,
  ) {
    // Check Idempotency Key
    if (dto.idempotencyKey) {
      const existing = await this.prisma.paymentOrder.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
        include: { invoice: true },
      });
      if (existing) {
        this.logger.log(`Idempotent order returned: ${existing.orderNumber}`);
        return {
          order: existing,
          isDuplicate: true,
        };
      }
    }

    const currency = (dto.currency || process.env.PAYMENT_CURRENCY || 'INR').toUpperCase();
    const isUsd = currency === 'USD';
    let amount = 0;
    let creditAmount: number | null = null;
    let planId: string | null = null;
    let billingCycle: BillingCycle = dto.billingCycle || 'MONTHLY';

    // Authoritative Server-Side Pricing Lookup
    if (dto.type === 'SUBSCRIPTION') {
      if (!dto.planId || !SUBSCRIPTION_PLANS[dto.planId]) {
        throw new BadRequestException(`Invalid subscription plan: ${dto.planId}`);
      }
      const plan = SUBSCRIPTION_PLANS[dto.planId];
      planId = plan.tier;

      if (plan.tier === 'FREE_TRIAL') {
        throw new BadRequestException('Free Trial does not require a checkout order');
      }

      if (billingCycle === 'ANNUAL') {
        amount = isUsd ? plan.priceAnnualUsd : plan.priceAnnualInr;
      } else {
        billingCycle = 'MONTHLY';
        amount = isUsd ? plan.priceMonthlyUsd : plan.priceMonthlyInr;
      }
    } else if (dto.type === 'CREDIT_PACK') {
      if (!dto.creditPackId || !CREDIT_PACKS[dto.creditPackId]) {
        throw new BadRequestException(`Invalid credit pack: ${dto.creditPackId}`);
      }
      const pack = CREDIT_PACKS[dto.creditPackId];
      amount = isUsd ? pack.priceUsd : pack.priceInr;
      creditAmount = pack.tokenAmount;
    } else {
      throw new BadRequestException(`Unsupported order type: ${dto.type}`);
    }

    if (amount <= 0) {
      throw new BadRequestException('Calculated order amount must be greater than zero');
    }

    // Generate unique order number
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const orderNumber = `SM-${dateStr}-${randomSuffix}`;

    // Resolve Provider Adapter
    const targetProvider = dto.provider || this.providerFactory.getDefaultProvider();
    const adapter = this.providerFactory.getAdapter(targetProvider);

    // Call Gateway Order API
    const gatewayOrder = await adapter.createOrder({
      orderNumber,
      amount,
      currency,
      customer: {
        id: user.id,
        name: user.name || user.email.split('@')[0],
        email: user.email,
        phone: dto.customerPhone,
      },
      notes: {
        orderType: dto.type,
        planId: planId || '',
        userId: user.id,
      },
    });

    // Persist Order in Database
    const paymentOrder = await this.prisma.paymentOrder.create({
      data: {
        orderNumber,
        userId: user.id,
        provider: adapter.providerName,
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        type: dto.type,
        planId,
        billingCycle,
        creditAmount,
        amount,
        currency,
        status: 'PENDING',
        idempotencyKey: dto.idempotencyKey || null,
        metadata: JSON.stringify({
          clientSecret: gatewayOrder.clientSecret,
          paymentSessionId: gatewayOrder.paymentSessionId,
          keyId: gatewayOrder.keyId,
        }),
      },
    });

    this.logger.log(`Created payment order ${orderNumber} (₹${amount}) for user ${user.email}`);

    return {
      order: paymentOrder,
      gateway: {
        provider: adapter.providerName,
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        amount,
        currency,
        keyId: gatewayOrder.keyId,
        paymentSessionId: gatewayOrder.paymentSessionId,
        clientSecret: gatewayOrder.clientSecret,
        providerPayload: gatewayOrder.providerPayload,
      },
    };
  }

  // -------------------------------------------------------------
  // 3. VERIFY PAYMENT & ATOMIC ENTITLEMENT ALLOCATION
  // -------------------------------------------------------------
  async verifyPayment(
    user: { id: string; email: string; name?: string },
    dto: VerifyPaymentDto,
  ) {
    const order = await this.prisma.paymentOrder.findFirst({
      where: {
        OR: [{ id: dto.orderId }, { orderNumber: dto.orderId }],
      },
      include: {
        invoice: true,
        user: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Order not found: ${dto.orderId}`);
    }

    if (order.userId !== user.id) {
      throw new ForbiddenException('Access denied to this payment order');
    }

    // Idempotent Check: If already processed, return existing status
    if (order.status === 'PAID') {
      return {
        success: true,
        alreadyProcessed: true,
        order,
        invoice: order.invoice,
        message: 'Payment has already been fulfilled',
      };
    }

    // Provider Verification
    const adapter = this.providerFactory.getAdapter(order.provider);
    const verification = await adapter.verifyPayment({
      gatewayOrderId: dto.gatewayOrderId || order.gatewayOrderId || order.orderNumber,
      gatewayPaymentId: dto.gatewayPaymentId,
      gatewaySignature: dto.gatewaySignature,
    });

    if (!verification.verified || verification.status !== 'SUCCESS') {
      this.logger.warn(`Verification failed for order ${order.orderNumber}: ${verification.errorMessage}`);
      await this.prisma.paymentOrder.update({
        where: { id: order.id },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException(
        verification.errorMessage || 'Payment could not be verified by the gateway',
      );
    }

    // ATOMIC DATABASE TRANSACTION FOR ENTITLEMENT & INVOICE
    return this.fulfillOrder(order, {
      gatewayPaymentId: dto.gatewayPaymentId,
      gatewaySignature: dto.gatewaySignature,
      paymentMethod: verification.paymentMethod,
      rawResponse: verification.rawResponse,
      customerName: user.name || user.email.split('@')[0],
      customerEmail: user.email,
    });
  }

  // -------------------------------------------------------------
  // 4. ATOMIC ORDER FULFILLMENT HELPER (Idempotent)
  // -------------------------------------------------------------
  async fulfillOrder(
    order: any,
    details: {
      gatewayPaymentId: string;
      gatewaySignature?: string;
      paymentMethod?: string;
      rawResponse?: any;
      customerName: string;
      customerEmail: string;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Guard against concurrent fulfillment
      const freshOrder = await tx.paymentOrder.findUnique({
        where: { id: order.id },
        include: { invoice: true },
      });

      if (freshOrder?.status === 'PAID') {
        return {
          success: true,
          alreadyProcessed: true,
          order: freshOrder,
          invoice: freshOrder.invoice,
        };
      }

      // 2. Mark Order as PAID
      const updatedOrder = await tx.paymentOrder.update({
        where: { id: order.id },
        data: { status: 'PAID' },
      });

      // 3. Create Payment Transaction
      const transaction = await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          userId: order.userId,
          provider: order.provider,
          gatewayPaymentId: details.gatewayPaymentId,
          gatewaySignature: details.gatewaySignature || null,
          amount: order.amount,
          currency: order.currency,
          status: 'SUCCESS',
          paymentMethod: details.paymentMethod || 'UPI',
          rawResponse: details.rawResponse ? JSON.stringify(details.rawResponse) : null,
        },
      });

      // 4. Allocate Entitlement
      if (order.type === 'SUBSCRIPTION' && order.planId) {
        // Upgrade User Tier
        await tx.user.update({
          where: { id: order.userId },
          data: { tier: order.planId },
        });

        // Calculate Period Dates
        const start = new Date();
        const end = new Date(start);
        if (order.billingCycle === 'ANNUAL') {
          end.setFullYear(end.getFullYear() + 1);
        } else {
          end.setDate(end.getDate() + 30);
        }

        // Upsert User Subscription
        await tx.userSubscription.upsert({
          where: { userId: order.userId },
          create: {
            userId: order.userId,
            planId: order.planId,
            status: 'ACTIVE',
            billingCycle: order.billingCycle || 'MONTHLY',
            currentPeriodStart: start,
            currentPeriodEnd: end,
            cancelAtPeriodEnd: false,
          },
          update: {
            planId: order.planId,
            status: 'ACTIVE',
            billingCycle: order.billingCycle || 'MONTHLY',
            currentPeriodStart: start,
            currentPeriodEnd: end,
            cancelAtPeriodEnd: false,
          },
        });
      } else if (order.type === 'CREDIT_PACK' && order.creditAmount) {
        // Update User Credit Wallet
        const wallet = await tx.userCreditWallet.upsert({
          where: { userId: order.userId },
          create: {
            userId: order.userId,
            balance: order.creditAmount,
            lifetimePurchased: order.creditAmount,
            lifetimeUsed: 0,
          },
          update: {
            balance: { increment: order.creditAmount },
            lifetimePurchased: { increment: order.creditAmount },
          },
        });

        // Record Credit Transaction
        await tx.creditTransaction.create({
          data: {
            userId: order.userId,
            type: 'PURCHASE',
            amount: order.creditAmount,
            balanceAfter: wallet.balance,
            referenceId: order.id,
            description: `Token pack purchase: ${order.creditAmount.toLocaleString()} tokens`,
          },
        });
      }

      // 5. Generate GST-Compliant Invoice
      const year = new Date().getFullYear();
      const invoiceCount = await tx.invoice.count();
      const invoiceNumber = `INV-${year}-${(invoiceCount + 1001).toString().padStart(5, '0')}`;

      // GST 18% calculation: Subtotal + 18% GST = Total Amount
      // Or price is inclusive: Subtotal = Total / 1.18; Tax = Total - Subtotal
      const taxRatePercent = 18.0;
      const subtotal = Number((order.amount / (1 + taxRatePercent / 100)).toFixed(2));
      const taxAmount = Number((order.amount - subtotal).toFixed(2));

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          orderId: order.id,
          userId: order.userId,
          customerName: details.customerName,
          customerEmail: details.customerEmail,
          subtotal,
          taxAmount,
          taxRatePercent,
          totalAmount: order.amount,
          currency: order.currency,
          status: 'PAID',
          notes: `Paid via ${order.provider} (${details.paymentMethod || 'DIGITAL'}) Ref: ${details.gatewayPaymentId}`,
        },
      });

      this.logger.log(`Order ${order.orderNumber} successfully fulfilled. Invoice: ${invoiceNumber}`);

      return {
        success: true,
        order: updatedOrder,
        transaction,
        invoice,
      };
    });
  }

  // -------------------------------------------------------------
  // 5. WEBHOOK PROCESSING (Idempotent & Replay Protected)
  // -------------------------------------------------------------
  async processWebhook(
    providerName: string,
    headers: Record<string, string>,
    rawBody: string,
  ) {
    const adapter = this.providerFactory.getAdapter(providerName);
    const event = await adapter.processWebhook(headers, rawBody);

    if (!event.verified) {
      throw new BadRequestException('Webhook signature verification failed');
    }

    // Check if event already processed
    const existingEvent = await this.prisma.paymentWebhookEvent.findUnique({
      where: { eventId: event.eventId },
    });

    if (existingEvent) {
      this.logger.log(`Webhook event ${event.eventId} already processed.`);
      return { status: 'already_processed', eventId: event.eventId };
    }

    // Store Webhook Event Log
    await this.prisma.paymentWebhookEvent.create({
      data: {
        provider: adapter.providerName,
        eventId: event.eventId,
        eventType: event.eventType,
        payload: JSON.stringify(event.rawPayload),
        status: event.status === 'SUCCESS' ? 'PROCESSED' : event.status,
      },
    });

    // Fulfill Order if payment is successful
    if (event.status === 'SUCCESS' && (event.orderNumber || event.gatewayOrderId)) {
      const order = await this.prisma.paymentOrder.findFirst({
        where: {
          OR: [
            { orderNumber: event.orderNumber },
            { gatewayOrderId: event.gatewayOrderId },
          ],
        },
        include: { user: true },
      });

      if (order && order.status !== 'PAID') {
        await this.fulfillOrder(order, {
          gatewayPaymentId: event.gatewayPaymentId || `wh_${Date.now()}`,
          paymentMethod: event.paymentMethod || 'WEBHOOK',
          rawResponse: event.rawPayload,
          customerName: order.user.name || order.user.email.split('@')[0],
          customerEmail: order.user.email,
        });
      }
    }

    return { status: 'success', eventId: event.eventId };
  }

  // -------------------------------------------------------------
  // 6. USER BILLING OVERVIEW
  // -------------------------------------------------------------
  async getUserBillingOverview(userId: string) {
    const [user, subscription, wallet, orders, invoices] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          tier: true,
          tokensUsed: true,
        },
      }),
      this.prisma.userSubscription.findUnique({
        where: { userId },
      }),
      this.prisma.userCreditWallet.findUnique({
        where: { userId },
      }),
      this.prisma.paymentOrder.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { invoice: true },
      }),
      this.prisma.invoice.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const planDef = SUBSCRIPTION_PLANS[user?.tier || 'FREE_TRIAL'] || SUBSCRIPTION_PLANS.FREE_TRIAL;

    return {
      tier: user?.tier || 'FREE_TRIAL',
      planName: planDef.name,
      planMonthlyTokens: planDef.monthlyTokens,
      tokensUsed: user?.tokensUsed || 0,
      creditWallet: {
        balance: wallet?.balance || 0,
        lifetimePurchased: wallet?.lifetimePurchased || 0,
        lifetimeUsed: wallet?.lifetimeUsed || 0,
      },
      subscription: subscription || {
        status: 'ACTIVE',
        billingCycle: 'FREE',
        currentPeriodStart: new Date(),
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
      },
      recentOrders: orders,
      recentInvoices: invoices,
    };
  }

  // -------------------------------------------------------------
  // 7. INVOICES
  // -------------------------------------------------------------
  async getUserInvoices(userId: string) {
    return this.prisma.invoice.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        order: {
          select: {
            orderNumber: true,
            type: true,
            planId: true,
            creditAmount: true,
          },
        },
      },
    });
  }

  async getInvoiceById(userId: string, invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (invoice.userId !== userId) {
      throw new ForbiddenException('Access denied to this invoice');
    }

    return invoice;
  }

  // -------------------------------------------------------------
  // 8. CANCEL SUBSCRIPTION
  // -------------------------------------------------------------
  async cancelSubscription(userId: string) {
    const sub = await this.prisma.userSubscription.findUnique({
      where: { userId },
    });

    if (!sub || sub.status !== 'ACTIVE') {
      throw new BadRequestException('No active paid subscription found to cancel');
    }

    const updated = await this.prisma.userSubscription.update({
      where: { userId },
      data: { cancelAtPeriodEnd: true },
    });

    return {
      success: true,
      message: 'Subscription will not renew at the end of the current billing cycle',
      subscription: updated,
    };
  }

  // -------------------------------------------------------------
  // 9. ADMIN: REVENUE & TRANSACTIONS MANAGEMENT
  // -------------------------------------------------------------
  async adminGetPayments(params: {
    page?: number;
    limit?: number;
    status?: string;
    provider?: string;
    search?: string;
  }) {
    const page = Math.max(Number(params.page) || 1, 1);
    const limit = Math.min(Math.max(Number(params.limit) || 20, 1), 100);
    const offset = (page - 1) * limit;

    const where: any = {};
    if (params.status) {
      where.status = params.status.toUpperCase();
    }
    if (params.provider) {
      where.provider = params.provider.toUpperCase();
    }
    if (params.search) {
      where.OR = [
        { orderNumber: { contains: params.search, mode: 'insensitive' } },
        { user: { email: { contains: params.search, mode: 'insensitive' } } },
      ];
    }

    const [total, orders, paidAgg, failedCount, pendingCount] = await Promise.all([
      this.prisma.paymentOrder.count({ where }),
      this.prisma.paymentOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
        include: {
          user: { select: { id: true, email: true, name: true } },
          invoice: true,
          transactions: true,
          refunds: true,
        },
      }),
      this.prisma.paymentOrder.aggregate({
        where: { status: 'PAID' },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.paymentOrder.count({ where: { status: 'FAILED' } }),
      this.prisma.paymentOrder.count({ where: { status: 'PENDING' } }),
    ]);

    return {
      orders,
      summary: {
        totalRevenue: paidAgg._sum.amount || 0,
        totalPaidOrders: paidAgg._count.id || 0,
        totalFailedOrders: failedCount,
        totalPendingOrders: pendingCount,
      },
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // -------------------------------------------------------------
  // 10. ADMIN: REFUND ORDER
  // -------------------------------------------------------------
  async adminRefundOrder(
    adminUser: { id: string; email: string },
    orderId: string,
    reason?: string,
  ) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { id: orderId },
      include: {
        transactions: true,
        invoice: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Order not found: ${orderId}`);
    }

    if (order.status !== 'PAID') {
      throw new BadRequestException(`Cannot refund order in status: ${order.status}`);
    }

    const successfulTx = order.transactions.find((t) => t.status === 'SUCCESS');
    const gatewayPaymentId = successfulTx?.gatewayPaymentId || order.gatewayOrderId || order.id;

    // Call Provider Adapter for Refund
    const adapter = this.providerFactory.getAdapter(order.provider);
    const refundRes = await adapter.refundPayment({
      gatewayPaymentId,
      amount: order.amount,
      currency: order.currency,
      reason,
    });

    return this.prisma.$transaction(async (tx) => {
      // 1. Update Order Status
      await tx.paymentOrder.update({
        where: { id: order.id },
        data: { status: 'REFUNDED' },
      });

      // 2. Create Refund Record
      const refundRecord = await tx.refund.create({
        data: {
          orderId: order.id,
          transactionId: successfulTx?.id || null,
          userId: order.userId,
          gatewayRefundId: refundRes.refundId,
          amount: order.amount,
          currency: order.currency,
          reason: reason || 'Admin initiated refund',
          status: refundRes.status,
          createdById: adminUser.id,
        },
      });

      // 3. Update Invoice
      if (order.invoice) {
        await tx.invoice.update({
          where: { id: order.invoice.id },
          data: { status: 'REFUNDED' },
        });
      }

      // 4. Downgrade or Adjust Credits
      if (order.type === 'SUBSCRIPTION') {
        await tx.user.update({
          where: { id: order.userId },
          data: { tier: 'FREE_TRIAL' },
        });
        await tx.userSubscription.updateMany({
          where: { userId: order.userId },
          data: { status: 'CANCELLED' },
        });
      } else if (order.type === 'CREDIT_PACK' && order.creditAmount) {
        await tx.userCreditWallet.updateMany({
          where: { userId: order.userId },
          data: { balance: { decrement: order.creditAmount } },
        });
        await tx.creditTransaction.create({
          data: {
            userId: order.userId,
            type: 'REFUND',
            amount: -order.creditAmount,
            balanceAfter: 0,
            referenceId: order.id,
            description: `Refund reversed tokens: -${order.creditAmount.toLocaleString()}`,
          },
        });
      }

      this.logger.log(`Order ${order.orderNumber} successfully refunded by ${adminUser.email}`);

      return {
        success: true,
        refund: refundRecord,
      };
    });
  }
}
