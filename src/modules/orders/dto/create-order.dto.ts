import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  ValidateIf
} from "class-validator";

export class CreateOrderDto {
  @ValidateIf((dto: CreateOrderDto) => !dto.customerEmail)
  @IsString()
  userId?: string;

  @ValidateIf((dto: CreateOrderDto) => !dto.userId)
  @IsEmail()
  customerEmail?: string;

  @IsOptional()
  @IsString()
  customerName?: string;

  @IsArray()
  @ArrayMinSize(1)
  productIds!: string[];

  @IsOptional()
  @IsString()
  currency?: string;
}
