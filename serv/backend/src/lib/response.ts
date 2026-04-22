export const json = (data: unknown, status = 200): Response =>
  Response.json(data, { status });