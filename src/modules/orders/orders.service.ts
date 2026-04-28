import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { OrderStatus, PaymentStatus } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateOrderDto } from "./dto/create-order.dto";

type UserContext = {
  id: string;
  role: "ADMIN" | "USER";
};

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateOrderDto, actor?: UserContext) {
    let userId = dto.userId ?? actor?.id;

    if (!userId) {
      if (!dto.customerEmail) {
        throw new BadRequestException("customerEmail is required when userId is missing");
      }

      const user = await this.prisma.user.upsert({
        where: { email: dto.customerEmail.trim().toLowerCase() },
        update: { name: dto.customerName ?? undefined },
        create: { email: dto.customerEmail.trim().toLowerCase(), name: dto.customerName }
      });

      userId = user.id;
    }

    if (actor && actor.role !== "ADMIN" && actor.id !== userId) {
      throw new ForbiddenException("Cannot create orders for another user");
    }

    const products = await this.prisma.product.findMany({
      where: {
        id: { in: dto.productIds },
        isActive: true
      },
      select: { id: true, price: true }
    });

    if (products.length !== dto.productIds.length) {
      throw new BadRequestException("One or more products are invalid or inactive");
    }

    const totalAmount = products.reduce((acc, item) => acc + Number(item.price), 0);

    return this.prisma.order.create({
      data: {
        userId,
        totalAmount,
        currency: dto.currency ?? "USD",
        items: {
          create: products.map((item) => ({
            productId: item.id,
            unitPrice: item.price,
            quantity: 1
          }))
        }
      },
      include: this.orderInclude()
    });
  }

  findAll() {
    return this.prisma.order.findMany({
      include: this.orderInclude(),
      orderBy: { createdAt: "desc" }
    });
  }

  async findOne(id: string, actor?: UserContext) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: this.orderInclude()
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    if (actor && actor.role !== "ADMIN" && order.userId !== actor.id) {
      throw new ForbiddenException("Cannot access another user's order");
    }

    return order;
  }

  async listMine(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: this.orderInclude(),
      orderBy: { createdAt: "desc" }
    });
  }

  async updateStatus(id: string, status: OrderStatus) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: { payment: true }
    });

    if (!order) {
      throw new NotFoundException("Order not found");
    }

    const updatedOrder = await this.prisma.order.update({
      where: { id },
      data: { status },
      include: this.orderInclude()
    });

    if (order.payment) {
      let paymentStatus: PaymentStatus = order.payment.status;
      if (status === "paid") paymentStatus = "paid";
      if (status === "canceled") paymentStatus = "canceled";
      if (status === "failed") paymentStatus = "failed";
      if (status === "refunded") paymentStatus = "refunded";
      if (status === "pending") paymentStatus = "pending";

      await this.prisma.payment.update({
        where: { id: order.payment.id },
        data: { status: paymentStatus }
      });
    }

    return updatedOrder;
  }

  private orderInclude() {
    return {
      user: { select: { id: true, email: true, name: true, role: true } },
      items: {
        include: {
          product: {
            include: { category: true }
          }
        }
      },
      payment: true
    } as const;
  }
}
