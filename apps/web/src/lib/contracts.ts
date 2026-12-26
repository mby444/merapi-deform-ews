import { z } from "zod";
import { ALERT_SEVERITIES, ALERT_STATUSES } from "./alerts";
import { isIsoDate, SECTOR_CODES } from "./domain";

export const AUDIT_ACTIONS = [
  "DATASET_VALIDATED", "DATASET_INGESTED", "PREDICTION_EXECUTED", "ALERT_REVIEWED", "BACKTEST_REPLAYED", "REPORT_EXPORTED",
] as const;

export const isoDate = z.string().refine(isIsoDate, "Tanggal wajib berformat YYYY-MM-DD dan sah.");

export const predictSchema = z.object({
  originDate: isoDate,
  threshold: z.number().min(0.1).max(0.9).optional(),
  isSimulation: z.boolean().default(false),
});

export const runSchema = z.object({ originDate: isoDate });

export const reviewSchema = z.object({
  fromStatus: z.enum(ALERT_STATUSES),
  toStatus: z.enum(ALERT_STATUSES),
  reviewerName: z.string().trim().min(2).max(120),
  reviewerRole: z.string().trim().min(2).max(80).default("ANALIS_BPPTKG"),
  rationale: z.string().trim().min(10, "Alasan teknis (rationale) minimal 10 karakter.").max(1000),
});

export const alertsQuerySchema = z.object({
  sectorCode: z.enum(SECTOR_CODES).optional(),
  status: z.enum(ALERT_STATUSES).optional(),
  severity: z.enum(ALERT_SEVERITIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const auditQuerySchema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const exportSchema = z.object({
  type: z.enum(["predictions", "evaluations", "alerts"]),
  format: z.enum(["csv", "json"]).default("csv"),
});

export type ReviewInput = z.infer<typeof reviewSchema>;
export type AlertsQuery = z.infer<typeof alertsQuerySchema>;

export const replaySchema = z.object({
  threshold: z.number().min(0.1).max(0.9).default(0.3),
  sectorCode: z.enum(SECTOR_CODES).optional(),
});
