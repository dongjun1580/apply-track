import { readCsrf, readJson } from "./browser-api";
import { parseGmailAuto, type GmailAuto } from "./gmail-inbox-response";
export type { GmailAuto };

export async function gmailAuto(action?: "enable" | "disable"): Promise<GmailAuto> {
  const csrf = action ? await readCsrf() : null;
  const response = await fetch("/api/gmail/auto" + (action ? "/" + action : ""), {
    method: csrf ? "POST" : "GET", cache: "no-store", redirect: "error",
    headers: csrf ? { [csrf.headerName]: csrf.token } : {},
  });
  const status = response.ok && parseGmailAuto(await readJson(response));
  if (!status || (action && status.enabled !== (action === "enable"))) {
    throw new Error("자동 확인 상태를 새로고침해 주세요.");
  }
  return status;
}
