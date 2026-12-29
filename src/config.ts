import "dotenv/config";

// All configuration comes from environment variables (12-factor style),
// so the same code runs locally, in CI and on AWS.
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. Did you copy .env.example to .env?`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required("DATABASE_URL"),
};
