import { existsSync } from "node:fs";

// Local development: variables are read from api/.env, which is never committed (see .env.example).
// On Render, they come from render.yaml and the dashboard: there is no .env file there.
if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}: copy api/.env.example to api/.env and fill it in.`);
  }
  return value;
}

// HS256 needs a secret at least as long as its 256-bit hash: a short one can be guessed
const JWT_SECRET_MIN_LENGTH = 32;

function jwtSecretFromEnv(): string {
  const secret = requiredEnv("JWT_SECRET");
  if (secret.length < JWT_SECRET_MIN_LENGTH) {
    throw new Error(
      `JWT_SECRET must contain at least ${JWT_SECRET_MIN_LENGTH} characters: see api/.env.example to generate one.`
    );
  }
  return secret;
}

export interface AppConfig {
  port: number;
  // Full connection URL, password included: it only ever comes from the environment
  databaseUrl: string;
  // "true" or "false" forces SSL on or off; when undefined, it is deduced from the database host
  databaseSsl?: string;
  // Secret that signs the access tokens: it only ever comes from the environment
  jwtSecret: string;
  // Lifetime of an access token ("1800s", "15m"…): short, to limit what a stolen token allows
  jwtExpiresIn: string;
}

export const config: AppConfig = {
  port: Number(process.env.PORT) || 3000,
  databaseUrl: requiredEnv("DATABASE_URL"),
  databaseSsl: process.env.DB_SSL,
  jwtSecret: jwtSecretFromEnv(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1800s",
};

export default config;
