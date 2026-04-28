import { InternalServerErrorException, UnauthorizedException } from "@nestjs/common";
import { JwtPayload, verify } from "jsonwebtoken";

type TokenPayload = JwtPayload & { sub?: string };

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new InternalServerErrorException("JWT_SECRET is missing or too weak");
  }

  return secret;
}

export function extractUserIdFromToken(authorization?: string): string {
  if (!authorization || !authorization.startsWith("Bearer ")) {
    throw new UnauthorizedException("Missing or invalid authorization header");
  }

  const token = authorization.slice("Bearer ".length).trim();
  if (!token) {
    throw new UnauthorizedException("Invalid token");
  }

  const jwtSecret = getJwtSecret();

  try {
    const payload = verify(token, jwtSecret) as TokenPayload;
    const userId = payload.sub;

    if (!userId) {
      throw new UnauthorizedException("Invalid token payload");
    }

    return userId;
  } catch {
    throw new UnauthorizedException("Invalid or expired token");
  }
}
