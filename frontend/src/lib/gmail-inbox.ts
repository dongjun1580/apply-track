import { readCsrf, readJson } from "./browser-api";
import { isUuid, parseCompanyView, parseGmailInbox, type GmailInbox } from "./gmail-inbox-response";
export type { GmailInbox };

export class GmailInboxConflict extends Error {}

export async function gmailInbox(action?: "sync" | "ignore" | "link" | "unlink", id?: string,
  applicationId?: string): Promise<GmailInbox> {
  let path = "/api/gmail/inbox";
  if (action === "sync") path = "/api/gmail/sync";
  if (action === "link" || action === "unlink" || action === "ignore") {
    if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new Error("메일을 다시 선택하세요.");
    if (action !== "ignore" && !isUuid(applicationId)) {
      throw new Error("지원 내역을 다시 확인하세요.");
    }
    path = "/api/gmail/messages/" + id + (action === "ignore" ? "/ignore" : "/" + action + "/" + applicationId);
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

export async function searchCompany(applicationId: string) {
  if (!isUuid(applicationId)) throw new Error("지원 내역을 다시 확인하세요.");
  const csrf = await readCsrf();
  const response = await fetch("/api/gmail/company/" + applicationId, {
    method: "POST", cache: "no-store", redirect: "error", headers: { [csrf.headerName]: csrf.token },
  });
  if (response.status === 409) throw new GmailInboxConflict();
  if (response.status === 422) throw new Error("저장된 회사명의 길이와 특수문자를 확인하세요.");
  if (response.status === 404) throw new Error("지원 내역을 찾을 수 없습니다.");
  const result = response.ok && parseCompanyView(await readJson(response), applicationId);
  if (!result) throw new Error("회사명 검색에 실패했습니다. Gmail 연결을 확인한 뒤 다시 시도하세요.");
  return result;
}
