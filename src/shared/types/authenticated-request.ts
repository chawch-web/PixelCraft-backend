import { Request } from "express";

export type AuthenticatedUser = {
  id: string;
  email: string;
  role: "ADMIN" | "USER";
  name?: string | null;
};

export type AuthenticatedRequest = Request & {
  user?: AuthenticatedUser;
};
