import { z } from "zod";
import {
  alertsQuerySchema, auditQuerySchema, exportSchema, predictSchema, replaySchema, reviewSchema, runSchema,
} from "./contracts";

type Json = Record<string, unknown>;

const schemaOf = (schema: z.ZodType) => z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Json;

function query(schema: z.ZodObject): Json[] {
  const json = schemaOf(schema) as { properties?: Record<string, Json>; required?: string[] };
  return Object.entries(json.properties ?? {}).map(([name, property]) => ({
    name,
    in: "query",
    required: json.required?.includes(name) ?? false,
    schema: property,
  }));
}

const pathParam = (name: string) => ({ name, in: "path", required: true, schema: { type: "string" } });
const jsonBody = (schema: z.ZodType) => ({ required: true, content: { "application/json": { schema: schemaOf(schema) } } });
const fileBody = {
  required: true,
  content: {
    "multipart/form-data": {
      schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } },
    },
  },
};

function operation(summary: string, extra: Json = {}, errors: Record<string, string> = {}, success = "200"): Json {
  return {
    summary,
    ...extra,
    responses: {
      [success]: { description: "Berhasil" },
      ...Object.fromEntries(Object.entries(errors).map(([status, description]) => [status, { description }])),
    },
  };
}

export function openApiDocument(): Json {
  return {
    openapi: "3.1.0",
    info: {
      title: "MerapiDeform EWS — API aplikasi",
      version: "1.0.0",
      description: "Purwarupa tanpa autentikasi: header x-actor-role dan x-actor-name hanya mengisi jejak audit.",
    },
    paths: {
      "/api/v1/health": { get: operation("Status web, layanan ML, dan database", {}, { "503": "Salah satu layanan mati" }) },
      "/api/v1/datasets/validate": {
        post: operation("Periksa CSV tanpa menyimpan", { requestBody: fileBody }, { "400": "Header salah", "413": "Lebih dari 10 MB", "415": "Bukan CSV" }),
      },
      "/api/v1/datasets/ingest": {
        post: operation("Simpan pengukuran dari CSV", { requestBody: fileBody }, { "422": "Tidak ada baris valid" }, "201"),
      },
      "/api/v1/predict/sector/{sectorCode}": {
        post: operation(
          "Nilai satu sektor; mode operasional dapat menerbitkan tiket",
          { parameters: [pathParam("sectorCode")], requestBody: jsonBody(predictSchema) },
          { "422": "Sektor MRI/tak dikenal atau ambang tidak sah", "503": "Layanan ML mati" },
        ),
      },
      "/api/v1/predict/run": { post: operation("Prediksi operasional seluruh sektor", { requestBody: jsonBody(runSchema) }) },
      "/api/v1/alerts": { get: operation("Daftar tiket", { parameters: query(alertsQuerySchema) }, { "400": "Parameter salah" }) },
      "/api/v1/alerts/{alertId}/review": {
        patch: operation(
          "Verifikasi tiket oleh analis",
          { parameters: [pathParam("alertId")], requestBody: jsonBody(reviewSchema) },
          { "404": "Tiket tidak ada", "409": "Transisi tidak sah", "422": "Alasan kurang dari 10 karakter" },
        ),
      },
      "/api/v1/models/registry": { get: operation("Registri model per sektor dan rezim") },
      "/api/v1/backtest/replay": {
        post: operation("Replay evaluasi 2010 dan 2011–2013", { requestBody: jsonBody(replaySchema) }, { "422": "Sektor tanpa model" }),
      },
      "/api/v1/audit-logs": { get: operation("Jejak audit", { parameters: query(auditQuerySchema) }, { "400": "Parameter salah" }) },
      "/api/v1/reports/export": {
        get: operation("Unduh prediksi, evaluasi, atau tiket (CSV/JSON)", { parameters: query(exportSchema) }, { "400": "Jenis atau format tidak didukung" }),
      },
    },
  };
}
