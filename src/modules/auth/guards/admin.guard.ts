import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { AuthGuard } from "./auth.guard";

@Injectable()
export class AdminGuard extends AuthGuard implements CanActivate {
  constructor(prisma: PrismaService) {
    super(prisma);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const authorized = await super.canActivate(context);
    if (!authorized) return false;

    const request = context.switchToHttp().getRequest<{ user?: { role?: string } }>();
    if (request.user?.role !== "ADMIN") {
      throw new ForbiddenException("Admin access required");
    }

    return true;
  }
}
