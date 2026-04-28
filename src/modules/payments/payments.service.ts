import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { PaymentStatus, SubscriptionStatus } from "@prisma/client";
import Stripe from "stripe";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateCheckoutDto } from "./dto/create-checkout.dto";
import { CreateSubscriptionSessionDto } from "./dto/create-subscription-session.dto";

type UserContext = {
  id: string;
  email: string;
  role: "ADMIN" | "USER";
};

@Injectable()
export class PaymentsService {
  private readonly stripe: Stripe | null;

  constructor(private readonly prisma: PrismaService) {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    this.stripe = stripeKey
      ? new Stripe(stripeKey, {
          apiVersion: "2024-06-20"
        })
      : null;
  }

  async createCheckoutSession(dto: CreateCheckoutDto, actor: UserContext) {
    const stripe = this.getStripe();
    const frontendUrl = process.env.FRONTEND_URL;
    if (!frontendUrl) {
      throw new BadRequestException("FRONTEND_URL is not configured");
    }

    const order = await this.resolveOrCreateOrder(dto, actor);
    const existingPaidPayment = await this.prisma.payment.findFirst({
      where: { orderId: order.id, status: "paid" }
    });

    if (existingPaidPayment) {
      throw new BadRequestException("Order is already paid");
    }

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = order.items.map((item) => ({
      quantity: item.quantity,
      price_data: {
        currency: order.currency.toLowerCase(),
        unit_amount: Math.round(Number(item.unitPrice) * 100),
        product_data: {
          name: item.product.title
        }
      }
    }));

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: actor.email,
      payment_method_types: ["card"],
      line_items: lineItems,
      success_url:
        process.env.STRIPE_SUCCESS_URL ||
        `${frontendUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${order.id}`,
      cancel_url: process.env.STRIPE_CANCEL_URL || `${frontendUrl}/payment/cancel?order_id=${order.id}`,
      metadata: {
        orderId: order.id,
        userId: actor.id
      }
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          stripeCheckoutSessionId: session.id,
          status: "pending"
        }
      });

      const current = await tx.payment.findUnique({ where: { orderId: order.id } });
      if (current) {
        await tx.payment.update({
          where: { id: current.id },
          data: {
            status: "pending",
            provider: "stripe",
            amount: order.totalAmount,
            currency: order.currency,
            stripeCheckoutSessionId: session.id
          }
        });
      } else {
        await tx.payment.create({
          data: {
            orderId: order.id,
            provider: "stripe",
            status: "pending",
            amount: order.totalAmount,
            currency: order.currency,
            stripeCheckoutSessionId: session.id
          }
        });
      }
    });

    return {
      orderId: order.id,
      sessionId: session.id,
      url: session.url
    };
  }

  async createSubscriptionSession(dto: CreateSubscriptionSessionDto, actor: UserContext) {
    const stripe = this.getStripe();
    const frontendUrl = process.env.FRONTEND_URL;
    if (!frontendUrl) {
      throw new BadRequestException("FRONTEND_URL is not configured");
    }

    const plan = await this.prisma.plan.findUnique({
      where: { id: dto.planId }
    });
    if (!plan || !plan.isActive || !plan.stripePriceId) {
      throw new NotFoundException("Subscription plan is unavailable");
    }

    const customerId = await this.getOrCreateCustomerId(actor.id, actor.email);

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      success_url: `${frontendUrl}/payment/success?subscription=1`,
      cancel_url: `${frontendUrl}/payment/cancel?subscription=1`,
      metadata: {
        userId: actor.id,
        planId: plan.id
      }
    });

    return { sessionId: session.id, url: session.url };
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    const stripe = this.getStripe();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new BadRequestException("STRIPE_WEBHOOK_SECRET is missing");
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch {
      throw new BadRequestException("Invalid Stripe signature");
    }

    const alreadyProcessed = await this.prisma.stripeWebhookEvent.findUnique({
      where: { eventId: event.id }
    });
    if (alreadyProcessed) {
      return { received: true, duplicate: true };
    }

    await this.prisma.stripeWebhookEvent.create({
      data: {
        eventId: event.id,
        eventType: event.type
      }
    });

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      await this.markCheckoutAsPaid(session);
    }

    if (event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      await this.markCheckoutAsFailed(session.id, "canceled");
    }

    if (event.type === "payment_intent.payment_failed") {
      const intent = event.data.object as Stripe.PaymentIntent;
      await this.prisma.payment.updateMany({
        where: { stripePaymentIntentId: intent.id },
        data: { status: "failed" }
      });
    }

    if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.created") {
      const subscription = event.data.object as Stripe.Subscription;
      await this.syncSubscription(subscription);
    }

    if (event.type === "customer.subscription.deleted") {
      const subscription = event.data.object as Stripe.Subscription;
      await this.prisma.subscription.updateMany({
        where: { stripeSubscriptionId: subscription.id },
        data: { status: "canceled" }
      });
    }

    return { received: true };
  }

  async getOrder(orderId: string, actor: UserContext) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          include: { product: true }
        },
        payment: true
      }
    });
    if (!order) throw new NotFoundException("Order not found");
    if (actor.role !== "ADMIN" && order.userId !== actor.id) {
      throw new ForbiddenException("Cannot access another user's order");
    }
    return order;
  }

  getMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: {
        items: {
          include: { product: true }
        },
        payment: true
      },
      orderBy: { createdAt: "desc" }
    });
  }

  getAdminPayments() {
    return this.prisma.payment.findMany({
      include: {
        order: {
          include: {
            user: {
              select: { id: true, email: true, name: true }
            }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    });
  }

  private getStripe() {
    if (!this.stripe) {
      throw new BadRequestException("Stripe is not configured. Set STRIPE_SECRET_KEY.");
    }
    return this.stripe;
  }

  private async resolveOrCreateOrder(dto: CreateCheckoutDto, actor: UserContext) {
    if (dto.orderId) {
      const order = await this.prisma.order.findUnique({
        where: { id: dto.orderId },
        include: {
          items: { include: { product: true } }
        }
      });
      if (!order) throw new NotFoundException("Order not found");
      if (actor.role !== "ADMIN" && order.userId !== actor.id) {
        throw new ForbiddenException("Cannot checkout another user's order");
      }
      return order;
    }

    if (!dto.productIds?.length) {
      throw new BadRequestException("productIds is required when orderId is not provided");
    }

    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.productIds }, isActive: true }
    });

    if (products.length !== dto.productIds.length) {
      throw new BadRequestException("Some selected products are invalid");
    }

    const total = products.reduce((acc, product) => acc + Number(product.price), 0);
    return this.prisma.order.create({
      data: {
        userId: actor.id,
        totalAmount: total,
        currency: "USD",
        status: "pending",
        items: {
          create: products.map((product) => ({
            productId: product.id,
            unitPrice: product.price,
            quantity: 1
          }))
        }
      },
      include: {
        items: { include: { product: true } }
      }
    });
  }

  private async markCheckoutAsPaid(session: Stripe.Checkout.Session) {
    const orderId = session.metadata?.orderId;
    if (!orderId) return;

    const paymentUpdate: { status: PaymentStatus; stripePaymentIntentId?: string; stripeCustomerId?: string } = {
      status: "paid"
    };
    if (typeof session.payment_intent === "string") {
      paymentUpdate.stripePaymentIntentId = session.payment_intent;
    }
    if (typeof session.customer === "string") {
      paymentUpdate.stripeCustomerId = session.customer;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: "paid",
          stripeCheckoutSessionId: session.id
        }
      });

      await tx.payment.updateMany({
        where: {
          OR: [{ orderId }, { stripeCheckoutSessionId: session.id }]
        },
        data: paymentUpdate
      });
    });
  }

  private async markCheckoutAsFailed(sessionId: string, status: PaymentStatus) {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: { stripeCheckoutSessionId: sessionId }
      });
      if (!payment) return;

      await tx.payment.update({
        where: { id: payment.id },
        data: { status }
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: { status: status === "canceled" ? "canceled" : "failed" }
      });
    });
  }

  private async syncSubscription(subscription: Stripe.Subscription) {
    const rawStatus = subscription.status as SubscriptionStatus;
    const status: SubscriptionStatus =
      rawStatus === "active" ||
      rawStatus === "trialing" ||
      rawStatus === "past_due" ||
      rawStatus === "canceled" ||
      rawStatus === "incomplete" ||
      rawStatus === "unpaid"
        ? rawStatus
        : "incomplete";

    const userId = subscription.metadata?.userId;
    const planId = subscription.metadata?.planId;
    if (!userId || !planId) return;

    await this.prisma.subscription.upsert({
      where: { stripeSubscriptionId: subscription.id },
      update: {
        status,
        stripeCustomerId: typeof subscription.customer === "string" ? subscription.customer : null,
        currentPeriodStart: new Date(subscription.current_period_start * 1000),
        currentPeriodEnd: new Date(subscription.current_period_end * 1000)
      },
      create: {
        userId,
        planId,
        status,
        stripeSubscriptionId: subscription.id,
        stripeCustomerId: typeof subscription.customer === "string" ? subscription.customer : null,
        currentPeriodStart: new Date(subscription.current_period_start * 1000),
        currentPeriodEnd: new Date(subscription.current_period_end * 1000)
      }
    });
  }

  private async getOrCreateCustomerId(userId: string, email: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId }
    });
    if (!user) throw new NotFoundException("User not found");
    if (user.stripeCustomerId) return user.stripeCustomerId;

    const stripe = this.getStripe();
    const customer = await stripe.customers.create({
      email
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: { stripeCustomerId: customer.id }
    });

    return customer.id;
  }
}
