import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateSubscriptionDto } from "./dto/create-subscription.dto";

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(payload: CreateSubscriptionDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: payload.parentEmail.trim().toLowerCase() },
      select: { id: true }
    });

    const request = await this.prisma.personalizedStoryRequest.create({
      data: {
        userId: user?.id,
        parentEmail: payload.parentEmail.trim().toLowerCase(),
        childName: payload.childName,
        childAge: payload.childAge,
        favoriteTheme: payload.favoriteTheme,
        childImageUrl: payload.childImageUrl
      }
    });

    const generatedStoryPreview = `Once upon a time, ${payload.childName} discovered a ${payload.favoriteTheme} world full of wonder...`;

    return {
      ...request,
      generatedStoryPreview
    };
  }
}
