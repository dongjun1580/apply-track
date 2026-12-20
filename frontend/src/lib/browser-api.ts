export type Csrf = { token: string; headerName: "X-CSRF-TOKEN" | "X-XSRF-TOKEN" };
export type Problem = { code?: unknown; detail?: unknown };

export async function readCsrf(signal?: AbortSignal): Promise<Csrf> {
  const response = await fetch("/api/auth/csrf", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("요청을 준비하지 못했습니다. 입력 내용은 유지됩니다.");
  const csrf = await response.json();
  if (typeof csrf.token !== "string" || !["X-CSRF-TOKEN", "X-XSRF-TOKEN"].includes(csrf.headerName)) {
    throw new Error("요청을 준비하지 못했습니다. 입력 내용은 유지됩니다.");
  }
  return { token: csrf.token, headerName: csrf.headerName };
}

export async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

export function problemOf(data: unknown): Problem | null {
  return data && typeof data === "object" ? data as Problem : null;
}

export function koreanError(error: unknown, fallback: string): string {
  const text = error instanceof Error ? error.message : "";
  return /[가-힣]/.test(text) ? text : fallback;
}
