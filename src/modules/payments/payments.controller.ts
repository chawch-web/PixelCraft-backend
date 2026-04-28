import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { AuthGuard } from "../auth/guards/auth.guard";
import { AdminGuard } from "../auth/guards/admin.guard";
import { AuthenticatedRequest } from "../../shared/types/authenticated-request";
import { CreateCheckoutDto } from "./dto/create-checkout.dto";
import { CreateSubscriptionSessionDto } from "./dto/create-subscription-session.dto";
import { PaymentsService } from "./payments.service";

@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post("payments/create-checkout-session")
  @UseGuards(AuthGuard)
  createCheckoutSession(@Body() dto: CreateCheckoutDto, @Req() request: AuthenticatedRequest) {
    return this.paymentsService.createCheckoutSession(dto, request.user!);
  }

  @Post("payments/create-subscription-session")
  @UseGuards(AuthGuard)
  createSubscriptionSession(@Body() dto: CreateSubscriptionSessionDto, @Req() request: AuthenticatedRequest) {
    return this.paymentsService.createSubscriptionSession(dto, request.user!);
  }

  @Post("payments/webhook")
  @HttpCode(200)
  handleWebhook(@Req() request: Request, @Headers("stripe-signature") signature: string) {
    return this.paymentsService.handleWebhook(request.body as Buffer, signature);
  }

  @Get("payments/order/:id")
  @UseGuards(AuthGuard)
  getOrderById(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return this.paymentsService.getOrder(id, request.user!);
  }

  @Get("payments/my-orders")
  @UseGuards(AuthGuard)
  getMyOrders(@Req() request: AuthenticatedRequest) {
    return this.paymentsService.getMyOrders(request.user!.id);
  }

  @Get("admin/payments")
  @UseGuards(AdminGuard)
  getAdminPayments() {
    return this.paymentsService.getAdminPayments();
  }
}
