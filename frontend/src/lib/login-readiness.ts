export type LoginReadiness = {
  kind: "signed-in" | "signed-out";
  googleConfigured: boolean;
  displayName: string | null;
};

export function loginReadiness(config: unknown, sessionStatus: number, session: unknown): LoginReadiness {
  if (!config || typeof config !== "object" || typeof (config as Record<string, unknown>).googleConfigured !== "boolean") {
    throw new Error("Invalid login configuration response");
  }
  const googleConfigured = (config as { googleConfigured: boolean }).googleConfigured;
  if (sessionStatus === 401) return { kind: "signed-out", googleConfigured, displayName: null };
  if (sessionStatus === 200 && session && typeof session === "object") {
    const user = session as Record<string, unknown>;
    if (user.authenticated === true && typeof user.displayName === "string") {
      return { kind: "signed-in", googleConfigured, displayName: user.displayName || "사용자" };
    }
  }
  throw new Error("Cannot verify login session");
}
