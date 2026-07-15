import type { Context } from "hono";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function errorResponse(c: Context, err: unknown) {
  if (err instanceof ApiError) {
    return c.json({ error: { message: err.message, code: err.code } }, err.status as 400 | 404 | 409 | 500);
  }
  console.error(err);
  return c.json({ error: { message: "Internal server error", code: "internal_error" } }, 500);
}
