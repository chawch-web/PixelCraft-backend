import { IsString } from "class-validator";

export class CreateSubscriptionSessionDto {
  @IsString()
  planId!: string;
}
