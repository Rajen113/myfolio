import { z } from "zod/v3";
import crypto from "node:crypto";
import fs from "fs";
import path from "path";

function loadEnvFile() {
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
          const [key, ...valParts] = trimmed.split("=");
          const val = valParts.join("=").replace(/^["']|["']$/g, "").trim();
          const cleanKey = key.trim();
          if (cleanKey && (!process.env[cleanKey] || process.env[cleanKey] === "")) {
            process.env[cleanKey] = val;
          }
        }
      }
    }
  } catch {
    // Ignore reading errors
  }

  // Keep local development usable without ever falling back to a predictable
  // authentication secret. Production still requires an explicit secret.
  if (process.env.NODE_ENV !== "production") {
    if (!process.env.DATABASE_URL || process.env.DATABASE_URL === "") {
      process.env.DATABASE_URL = "postgresql://postgres:password@localhost:5432/myfolio?schema=public";
    }
    if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET === "") {
      process.env.AUTH_SECRET = crypto.randomBytes(32).toString("hex");
    }
  }
}

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL environment variable is required."),
  AUTH_SECRET: z.string().min(1, "AUTH_SECRET environment variable is required."),
  NEXTAUTH_URL: z.string().url("NEXTAUTH_URL must be a valid URL.").optional(),
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().default("myfolio.com"),
  MYFOLIO_DOMAIN_TARGET: z.string().default("cname.myfolio.com"),
  NEXT_PUBLIC_SITE_PROTOCOL: z.string().default("https:"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export function validateEnv() {
  loadEnvFile();
  const result = envSchema.safeParse(process.env);
  const productionErrors: string[] = [];

  if (process.env.NODE_ENV === "production") {
    if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
      productionErrors.push("AUTH_SECRET must be at least 32 characters in production.");
    }

    if (!process.env.NEXTAUTH_URL) {
      productionErrors.push("NEXTAUTH_URL is required in production.");
    }

    if (!process.env.DATABASE_URL?.startsWith("postgresql://")) {
      productionErrors.push("DATABASE_URL must be a PostgreSQL connection string in production.");
    }
  }

  if (!result.success || productionErrors.length > 0) {
    console.error("❌ Environment validation error:");
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      for (const [field, messages] of Object.entries(errors)) {
        console.error(`  - ${field}: ${messages?.join(", ")}`);
      }
    }
    for (const error of productionErrors) {
      console.error(`  - ${error}`);
    }

    if (process.env.NODE_ENV === "production" || process.env.STRICT_ENV_CHECK === "true") {
      throw new Error("Fatal: Missing or invalid production environment variables.");
    }
  }

  return result.success && productionErrors.length === 0 ? result.data : null;
}
