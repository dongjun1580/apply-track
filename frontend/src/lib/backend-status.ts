import "server-only";

export async function isBackendReady(): Promise<boolean> {
  const backendUrl = process.env.BACKEND_URL;
  if (!backendUrl) return false;

  try {
    const response = await fetch(`${backendUrl}/actuator/health/readiness`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return false;

    const body: unknown = await response.json();
    return typeof body === "object" && body !== null && "status" in body && body.status === "UP";
  } catch {
    return false;
  }
}
