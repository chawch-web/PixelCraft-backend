import { ArrayMinSize, IsArray, IsEmail, IsOptional, IsString } from "class-validator";

export class CreateCheckoutDto {
  @IsOptional()
  @IsString()
  orderId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  productIds?: string[];

  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  customerName?: string;
}
