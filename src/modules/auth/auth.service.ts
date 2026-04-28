import { ConflictException, Injectable, InternalServerErrorException, UnauthorizedException } from "@nestjs/common";
import { compare, hash } from "bcryptjs";
import { createHash } from "crypto";
import { sign } from "jsonwebtoken";
import { StringValue } from "ms";
import { PrismaService } from "../../prisma/prisma.service";
import { RegisterDto } from "./dto/register.dto";

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      throw new InternalServerErrorException("JWT_SECRET is missing or too weak");
    }

    return secret;
  }

  private async hashPassword(password: string): Promise<string> {
    const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
    return hash(password, Number.isFinite(rounds) ? rounds : 12);
  }

  private async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return compare(password, hashedPassword);
  }

  private isLegacySha256Hash(hashedPassword: string): boolean {
    return /^[a-f0-9]{64}$/i.test(hashedPassword);
  }

  private createAccessToken(user: { id: string; email: string; role: string }): string {
    const expiresIn = (process.env.JWT_EXPIRES_IN ?? "7d") as StringValue;
    return sign(
      {
        email: user.email,
        role: user.role
      },
      this.getJwtSecret(),
      {
        subject: user.id,
        expiresIn
      }
    );
  }

  private toSafeUser(user: { id: string; email: string; name: string | null; role: string }) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    };
  }

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (!user) {
      throw new UnauthorizedException("Invalid email or password");
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const validPassword = await this.verifyPassword(password, user.passwordHash);
    if (validPassword) {
      return {
        token: this.createAccessToken(user),
        user: this.toSafeUser(user)
      };
    }

    if (!this.isLegacySha256Hash(user.passwordHash)) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const legacyHash = createHash("sha256").update(password).digest("hex");
    if (legacyHash !== user.passwordHash) {
      throw new UnauthorizedException("Invalid email or password");
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await this.hashPassword(password)
      }
    });

    return {
      token: this.createAccessToken(user),
      user: this.toSafeUser(user)
    };
  }

  async register(payload: RegisterDto) {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (existingUser) {
      throw new ConflictException("Email already in use");
    }

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        name: payload.fullName,
        passwordHash: await this.hashPassword(payload.password)
      }
    });

    return {
      token: this.createAccessToken(user),
      user: this.toSafeUser(user)
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId }
    });

    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    return this.toSafeUser(user);
  }

  logout() {
    return { success: true };
  }
}
