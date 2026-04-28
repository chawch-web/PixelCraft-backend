import * as Joi from "joi";

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid("development", "test", "production").default("development"),
  PORT: Joi.number().default(4000),
  CORS_ORIGIN: Joi.string().default("http://localhost:3000"),
  DATABASE_URL: Joi.string().required(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default("7d"),
  BCRYPT_ROUNDS: Joi.number().min(10).max(14).default(12),
  FRONTEND_URL: Joi.string().uri().required(),
  BACKEND_URL: Joi.string().uri().required(),
  STRIPE_SECRET_KEY: Joi.string().allow("").default(""),
  STRIPE_WEBHOOK_SECRET: Joi.string().allow("").default(""),
  STRIPE_SUCCESS_URL: Joi.string().allow("").default(""),
  STRIPE_CANCEL_URL: Joi.string().allow("").default(""),
  EMAIL_HOST: Joi.string().allow("").default(""),
  EMAIL_PORT: Joi.number().default(587),
  EMAIL_USER: Joi.string().allow("").default(""),
  EMAIL_PASSWORD: Joi.string().allow("").default(""),
  ADMIN_EMAIL: Joi.string().email().allow("").default("")
});
