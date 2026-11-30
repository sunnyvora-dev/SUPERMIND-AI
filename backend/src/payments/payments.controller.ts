import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  RawBodyRequest,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PaymentsService, CreateOrderDto, VerifyPaymentDto } from './payments.service';

@ApiTags('Payments & Billing')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // -------------------------------------------------------------
  // PUBLIC PLAN & PRODUCT CATALOG
  // -------------------------------------------------------------
  @Get('plans')
  @ApiOperation({ summary: 'Retrieve authoritative subscription plans, pricing, and credit packs' })
  getPlans() {
    return this.paymentsService.getPlans();
  }

  // -------------------------------------------------------------
  // CUSTOMER ORDER CREATION
  // -------------------------------------------------------------
  @Post('orders/create')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an internal and payment gateway order' })
  async createOrder(@Req() req: any, @Body() dto: CreateOrderDto) {
    return this.paymentsService.createOrder(req.user, dto);
  }

  // -------------------------------------------------------------
  // CUSTOMER PAYMENT VERIFICATION
  // -------------------------------------------------------------
  @Post('verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cryptographically verify payment and atomically fulfill entitlement' })
  async verifyPayment(@Req() req: any, @Body() dto: VerifyPaymentDto) {
    return this.paymentsService.verifyPayment(req.user, dto);
  }

  // -------------------------------------------------------------
  // PAYMENT GATEWAY WEBHOOK INGESTION
  // -------------------------------------------------------------
  @Post('webhook/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive and verify official webhook notifications from payment gateways' })
  async handleWebhook(
    @Param('provider') provider: string,
    @Headers() headers: Record<string, string>,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: any,
  ) {
    // Extract raw string body for cryptographic HMAC verification
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    return this.paymentsService.processWebhook(provider, headers, rawBody);
  }

  // -------------------------------------------------------------
  // CUSTOMER BILLING OVERVIEW & ENTITLEMENTS
  // -------------------------------------------------------------
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user subscription, credit balance, and recent billing transactions' })
  async getMyBilling(@Req() req: any) {
    return this.paymentsService.getUserBillingOverview(req.user.id);
  }

  // -------------------------------------------------------------
  // CUSTOMER INVOICES
  // -------------------------------------------------------------
  @Get('invoices')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get user tax-compliant invoice history' })
  async getMyInvoices(@Req() req: any) {
    return this.paymentsService.getUserInvoices(req.user.id);
  }

  @Get('invoices/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get specific invoice details with GST and itemized breakdown' })
  async getInvoiceById(@Req() req: any, @Param('id') id: string) {
    return this.paymentsService.getInvoiceById(req.user.id, id);
  }

  // -------------------------------------------------------------
  // CUSTOMER SUBSCRIPTION CANCELLATION
  // -------------------------------------------------------------
  @Post('subscription/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cancel active subscription renewal at end of current period' })
  async cancelSubscription(@Req() req: any) {
    return this.paymentsService.cancelSubscription(req.user.id);
  }

  // -------------------------------------------------------------
  // ADMIN: PAYMENTS MANAGEMENT & REVENUE REPORTING
  // -------------------------------------------------------------
  @Get('admin/orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN', 'ADMIN', 'FINANCE')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Administrative: Fetch all orders, revenue aggregates, and transaction logs' })
  async adminGetPayments(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('provider') provider?: string,
    @Query('search') search?: string,
  ) {
    return this.paymentsService.adminGetPayments({ page, limit, status, provider, search });
  }

  // -------------------------------------------------------------
  // ADMIN: REFUND ORDER
  // -------------------------------------------------------------
  @Post('admin/orders/:id/refund')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN', 'ADMIN', 'FINANCE')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Administrative: Issue a gateway refund and reverse entitlements' })
  async adminRefundOrder(
    @Req() req: any,
    @Param('id') orderId: string,
    @Body('reason') reason?: string,
  ) {
    return this.paymentsService.adminRefundOrder(req.user, orderId, reason);
  }
}
