import { readCsrf, readJson } from "./browser-api";
import { parseGmailInbox, type GmailInbox } from "./gmail-inbox-response";
export type { GmailInbox };

export class GmailInboxConflict extends Error {}

export async function gmailInbox(action?: "sync" | "ignore" | "link", id?: string,
  applicationId?: string): Promise<GmailInbox> {
  let path = "/api/gmail/inbox";
  if (action === "sync") path = "/api/gmail/sync";
  if (action === "link" || action === "ignore") {
    if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new Error("메일을 다시 선택하세요.");
    if (action === "link" && (!applicationId || !/^[a-f0-9-]{36}$/i.test(applicationId))) {
      throw new Error("지원 내역을 다시 확인하세요.");
    }
    path = "/api/gmail/messages/" + id + (action === "link" ? "/link/" + applicationId : "/ignore");
  }
  const csrf = action ? await readCsrf() : null;
  const response = await fetch(path, {
    method: csrf ? "POST" : "GET", cache: "no-store", redirect: "error",
    headers: csrf ? { [csrf.headerName]: csrf.token } : {},
  });
  if (response.status === 409) throw new GmailInboxConflict();
  const inbox = response.ok && parseGmailInbox(await readJson(response));
  if (!inbox) throw new Error("Gmail 연결과 메일 상태를 다시 확인하세요.");
  return inbox;
}
