import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { CreateOrderDto } from "./dto/create-order.dto";
import { OrdersService } from "./orders.service";
import { UpdateOrderStatusDto } from "./dto/update-order-status.dto";
import { AdminGuard } from "../auth/guards/admin.guard";
import { AuthGuard } from "../auth/guards/auth.guard";
import { AuthenticatedRequest } from "../../shared/types/authenticated-request";

@Controller("orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @UseGuards(AdminGuard)
  findAll() {
    return this.ordersService.findAll();
  }

  @Get("mine/list")
  @UseGuards(AuthGuard)
  mine(@Req() request: AuthenticatedRequest) {
    return this.ordersService.listMine(request.user!.id);
  }

  @Get(":id")
  @UseGuards(AuthGuard)
  findOne(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return this.ordersService.findOne(id, {
      id: request.user!.id,
      role: request.user!.role
    });
  }

  @Post()
  @UseGuards(AuthGuard)
  create(@Body() dto: CreateOrderDto, @Req() request: AuthenticatedRequest) {
    return this.ordersService.create(dto, {
      id: request.user!.id,
      role: request.user!.role
    });
  }

  @Patch(":id/status")
  @UseGuards(AdminGuard)
  updateStatus(@Param("id") id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.ordersService.updateStatus(id, dto.status);
  }
}
