// error-handler.ts
import { ApiError } from "../lib/errors";

export function handleError(error: unknown): Response {
  console.error("Error:", error);

  if (error instanceof ApiError) {
    return new Response(
      JSON.stringify({
        success: false,
        error: {
          message: error.message,
          code: error.code,
        },
      }),
      {
        status: error.statusCode,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  // Unknown error
  return new Response(
    JSON.stringify({
      success: false,
      error: {
        message: "Internal server error",
        code: "INTERNAL_ERROR",
      },
    }),
    {
      status: 500,
      headers: { "Content-Type": "application/json" },
    }
  );
}