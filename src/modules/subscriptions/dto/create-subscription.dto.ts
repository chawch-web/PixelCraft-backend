import { IsEmail, IsInt, IsString, Max, Min } from "class-validator";

export class CreateSubscriptionDto {
  @IsEmail()
  parentEmail!: string;

  @IsString()
  childName!: string;

  @IsInt()
  @Min(1)
  @Max(14)
  childAge!: number;

  @IsString()
  favoriteTheme!: string;

  @IsString()
  childImageUrl!: string;
}
