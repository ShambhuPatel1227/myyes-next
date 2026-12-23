/** Base address of the platform API. Set NEXT_PUBLIC_API_URL outside local work. */
export const PLATFORM_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api/v1"
).replace(/\/+$/, "");
