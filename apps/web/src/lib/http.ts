import { ZodError } from "zod";

export class AppHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "APP_ERROR",
  ) {
    super(message);
    this.name = "AppHttpError";
  }
}

export function handleRouteError(error: unknown): Response {
  if (error instanceof AppHttpError) {
    return Response.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error instanceof ZodError) {
    return Response.json(
      {
        error: error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "),
        code: "VALIDATION_ERROR",
      },
      { status: 400 },
    );
  }
  if (error instanceof SyntaxError) {
    return Response.json({ error: "Body JSON tidak valid.", code: "INVALID_JSON" }, { status: 400 });
  }
  console.error("[BFF_ERROR]", error);
  return Response.json({ error: "Terjadi kesalahan internal server.", code: "INTERNAL_ERROR" }, { status: 500 });
}
