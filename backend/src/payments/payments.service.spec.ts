import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../database/prisma.service';
import { PaymentProviderFactory } from './adapters/payment-provider.factory';
import { RazorpayAdapter } from './adapters/razorpay.adapter';
import { CashfreeAdapter } from './adapters/cashfree.adapter';
import { StripeAdapter } from './adapters/stripe.adapter';

describe('PaymentsService — Comprehensive Payment Gateway Test Suite', () => {
  let service: PaymentsService;
  let prisma: any;
  let providerFactory: PaymentProviderFactory;

  const mockUser = {
    id: 'user-uuid-101',
    email: 'developer@supermind.ai',
    name: 'Lead Developer',
  };

  const otherUser = {
    id: 'user-uuid-999',
    email: 'intruder@external.io',
    name: 'Intruder',
  };

  beforeEach(async () => {
    prisma = {
      paymentOrder: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn().mockResolvedValue(10),
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 5000 }, _count: { id: 5 } }),
      },
      paymentTransaction: {
        create: jest.fn(),
      },
      paymentWebhookEvent: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      userSubscription: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      userCreditWallet: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        updateMany: jest.fn(),
      },
      creditTransaction: {
        create: jest.fn(),
      },
      invoice: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(42),
        create: jest.fn(),
        update: jest.fn(),
      },
      refund: {
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        PaymentProviderFactory,
        RazorpayAdapter,
        CashfreeAdapter,
        StripeAdapter,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
    providerFactory = module.get<PaymentProviderFactory>(PaymentProviderFactory);
  });

  describe('1. Authoritative Catalog & Pricing', () => {
    it('should return subscription plans with 18% GST and business entity metadata', () => {
      const result = service.getPlans();
      expect(result.plans.length).toBeGreaterThan(0);
      expect(result.creditPacks.length).toBeGreaterThan(0);
      expect(result.taxRatePercent).toBe(18.0);
      expect(result.business.gstin).toBe('27AABCS1429B1Z');
      expect(result.defaultProvider).toBe('RAZORPAY');
    });

    it('should reject checkout creation for Free Trial', async () => {
      await expect(
        service.createOrder(mockUser, {
          type: 'SUBSCRIPTION',
          planId: 'FREE_TRIAL',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject invalid subscription plan ID', async () => {
      await expect(
        service.createOrder(mockUser, {
          type: 'SUBSCRIPTION',
          planId: 'NON_EXISTENT_PLAN',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('2. Order Creation & Idempotency', () => {
    it('should create an internal order with server-side authoritative pricing for PRO plan', async () => {
      prisma.paymentOrder.create.mockImplementation((args: any) => ({
        id: 'order-1',
        ...args.data,
      }));

      const res = await service.createOrder(mockUser, {
        type: 'SUBSCRIPTION',
        planId: 'PRO',
        billingCycle: 'MONTHLY',
      });

      expect(res.order.amount).toBe(2499);
      expect(res.order.currency).toBe('INR');
      expect(res.order.planId).toBe('PRO');
      expect(res.order.status).toBe('PENDING');
      expect(res.gateway.keyId).toBeDefined();
    });

    it('should return existing order when duplicate idempotencyKey is supplied', async () => {
      const existingOrder = {
        id: 'existing-order-id',
        orderNumber: 'SM-20261130-XYZ',
        amount: 2499,
        status: 'PENDING',
        idempotencyKey: 'idemp-12345',
      };
      prisma.paymentOrder.findUnique.mockResolvedValue(existingOrder);

      const res = await service.createOrder(mockUser, {
        type: 'SUBSCRIPTION',
        planId: 'PRO',
        idempotencyKey: 'idemp-12345',
      });

      expect(res.isDuplicate).toBe(true);
      expect(res.order.id).toBe('existing-order-id');
      expect(prisma.paymentOrder.create).not.toHaveBeenCalled();
    });
  });

  describe('3. Payment Verification & Security', () => {
    it('should reject verification if requested by an unauthorized user', async () => {
      prisma.paymentOrder.findFirst.mockResolvedValue({
        id: 'order-10',
        userId: mockUser.id, // owned by mockUser
        status: 'PENDING',
      });

      await expect(
        service.verifyPayment(otherUser, {
          orderId: 'order-10',
          gatewayPaymentId: 'pay_123',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should atomically fulfill subscription and generate GST tax invoice', async () => {
      const pendingOrder = {
        id: 'order-sub-1',
        orderNumber: 'SM-20261130-AAA',
        userId: mockUser.id,
        provider: 'RAZORPAY',
        type: 'SUBSCRIPTION',
        planId: 'PRO',
        billingCycle: 'MONTHLY',
        amount: 2499,
        currency: 'INR',
        status: 'PENDING',
      };

      prisma.paymentOrder.findFirst.mockResolvedValue(pendingOrder);
      prisma.paymentOrder.findUnique.mockResolvedValue(pendingOrder);
      prisma.paymentOrder.update.mockResolvedValue({ ...pendingOrder, status: 'PAID' });
      prisma.paymentTransaction.create.mockResolvedValue({ id: 'tx-1' });
      prisma.userSubscription.upsert.mockResolvedValue({ id: 'sub-1', planId: 'PRO' });
      prisma.invoice.create.mockImplementation((args: any) => ({
        id: 'inv-1',
        ...args.data,
      }));

      const res = await service.verifyPayment(mockUser, {
        orderId: 'order-sub-1',
        gatewayOrderId: 'order_sim_123',
        gatewayPaymentId: 'pay_sim_123',
      });

      expect(res.success).toBe(true);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { tier: 'PRO' },
      });
      expect(prisma.invoice.create).toHaveBeenCalled();
    });

    it('should be idempotent and not re-grant entitlements if order is already PAID', async () => {
      const paidOrder = {
        id: 'order-already-paid',
        userId: mockUser.id,
        status: 'PAID',
        invoice: { invoiceNumber: 'INV-2026-01042' },
      };
      prisma.paymentOrder.findFirst.mockResolvedValue(paidOrder);

      const res = await service.verifyPayment(mockUser, {
        orderId: 'order-already-paid',
        gatewayPaymentId: 'pay_repeat',
      });

      expect(res.alreadyProcessed).toBe(true);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.invoice.create).not.toHaveBeenCalled();
    });

    it('should allocate extra token credits for CREDIT_PACK order', async () => {
      const creditOrder = {
        id: 'order-pack-1',
        orderNumber: 'SM-20261130-BBB',
        userId: mockUser.id,
        provider: 'RAZORPAY',
        type: 'CREDIT_PACK',
        creditAmount: 500_000,
        amount: 1199,
        currency: 'INR',
        status: 'PENDING',
      };

      prisma.paymentOrder.findFirst.mockResolvedValue(creditOrder);
      prisma.paymentOrder.findUnique.mockResolvedValue(creditOrder);
      prisma.paymentOrder.update.mockResolvedValue({ ...creditOrder, status: 'PAID' });
      prisma.userCreditWallet.upsert.mockResolvedValue({
        userId: mockUser.id,
        balance: 500_000,
      });
      prisma.invoice.create.mockResolvedValue({ invoiceNumber: 'INV-2026-01043' });

      const res = await service.verifyPayment(mockUser, {
        orderId: 'order-pack-1',
        gatewayPaymentId: 'pay_pack_123',
      });

      expect(res.success).toBe(true);
      expect(prisma.userCreditWallet.upsert).toHaveBeenCalled();
      expect(prisma.creditTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: mockUser.id,
          type: 'PURCHASE',
          amount: 500_000,
        }),
      });
    });
  });

  describe('4. Webhook Processing & Replay Protection', () => {
    it('should prevent replay attacks by rejecting duplicate webhook events', async () => {
      prisma.paymentWebhookEvent.findUnique.mockResolvedValue({
        id: 'wh-evt-1',
        eventId: 'evt_duplicate_id',
      });

      const rawBody = JSON.stringify({
        event: 'payment.captured',
        event_id: 'evt_duplicate_id',
        payload: {},
      });

      const res = await service.processWebhook(
        'razorpay',
        { 'x-razorpay-signature': 'sig' },
        rawBody,
      );

      expect(res.status).toBe('already_processed');
      expect(prisma.paymentOrder.update).not.toHaveBeenCalled();
    });
  });

  describe('5. Admin Refund & Reversal', () => {
    it('should refund paid order, update invoice, and reverse entitlements', async () => {
      const paidOrder = {
        id: 'order-to-refund',
        orderNumber: 'SM-20261130-CCC',
        userId: mockUser.id,
        provider: 'RAZORPAY',
        type: 'SUBSCRIPTION',
        planId: 'PRO',
        amount: 2499,
        currency: 'INR',
        status: 'PAID',
        transactions: [{ id: 'tx-1', status: 'SUCCESS', gatewayPaymentId: 'pay_123' }],
        invoice: { id: 'inv-1' },
      };

      prisma.paymentOrder.findUnique.mockResolvedValue(paidOrder);
      prisma.refund.create.mockResolvedValue({ id: 'rfnd-1' });

      const adminUser = { id: 'admin-1', email: 'admin@supermind.ai' };
      const res = await service.adminRefundOrder(adminUser, 'order-to-refund', 'Customer cancellation request');

      expect(res.success).toBe(true);
      expect(prisma.paymentOrder.update).toHaveBeenCalledWith({
        where: { id: 'order-to-refund' },
        data: { status: 'REFUNDED' },
      });
      expect(prisma.invoice.update).toHaveBeenCalledWith({
        where: { id: 'inv-1' },
        data: { status: 'REFUNDED' },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { tier: 'FREE_TRIAL' },
      });
    });

    it('should reject refund on non-PAID order', async () => {
      prisma.paymentOrder.findUnique.mockResolvedValue({
        id: 'order-pending',
        status: 'PENDING',
        transactions: [],
      });

      await expect(
        service.adminRefundOrder(
          { id: 'admin-1', email: 'admin@supermind.ai' },
          'order-pending',
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('6. Subscription Cancellation', () => {
    it('should set cancelAtPeriodEnd flag on user subscription', async () => {
      prisma.userSubscription.findUnique.mockResolvedValue({
        userId: mockUser.id,
        status: 'ACTIVE',
      });
      prisma.userSubscription.update.mockResolvedValue({
        userId: mockUser.id,
        cancelAtPeriodEnd: true,
      });

      const res = await service.cancelSubscription(mockUser.id);
      expect(res.success).toBe(true);
      expect(prisma.userSubscription.update).toHaveBeenCalledWith({
        where: { userId: mockUser.id },
        data: { cancelAtPeriodEnd: true },
      });
    });
  });
});
