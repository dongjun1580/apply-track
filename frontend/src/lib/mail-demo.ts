import { readCsrf, readJson } from "./browser-api";
import { parseMailState, type MailState } from "./mail-state";
export type { MailState };

type Action = "connect" | "disconnect" | "sync" | "fail" | "review" | "ignore";

export async function mailDemo(action?: Action, id?: string): Promise<MailState> {
  const message = action === "review" || action === "ignore";
  if (message && (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id))) throw new Error("메일 번호를 확인하세요.");
  const path = message ? "/messages/" + id + "/" + action : action ? "/" + action : "";
  const csrf = action ? await readCsrf() : null;
  const response = await fetch("/api/mail-demo" + path, {
    method: action ? "POST" : "GET",
    headers: csrf ? { [csrf.headerName]: csrf.token } : {},
    cache: "no-store",
  });
  const state = response.ok && parseMailState(await readJson(response));
  if (!state) throw new Error("모의 메일 상태를 다시 확인해 주세요.");
  return state;
}
