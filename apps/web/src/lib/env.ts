import { z } from "zod";

const schema = z.object({
  ML_API_URL: z.url().default("http://localhost:8000"),
  ALERT_TRIGGER: z.enum(["rule", "ml", "either"]).default("rule"),
  SLOPE_ALERT_MM_PER_DAY: z.coerce.number().negative().default(-2.0),
  DEFAULT_ALERT_THRESHOLD: z.coerce.number().min(0.1).max(0.9).default(0.3),
});

export type ServerEnv = z.infer<typeof schema>;

export function serverEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  return schema.parse(source);
}
