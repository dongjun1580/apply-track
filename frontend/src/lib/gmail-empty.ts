import type { GmailInbox } from "./gmail-inbox-response.ts";

type GmailInboxMessage = GmailInbox["messages"][number];

export type GmailEmptyState =
  | "visible"
  | "running"
  | "failed"
  | "more"
  | "other"
  | "ignored"
  | "ready"
  | "empty";

function isVisibleMessage(message: GmailInboxMessage, applicationId?: string): boolean {
  if (message.ignored) return false;
  if (applicationId === undefined) return true;
  return message.applicationId === null || message.applicationId === applicationId;
}

export function visibleGmailMessages(
  inbox: GmailInbox,
  applicationId?: string,
): GmailInbox["messages"] {
  return inbox.messages.filter((message) => isVisibleMessage(message, applicationId));
}

export function gmailEmpty(
  inbox: GmailInbox,
  applicationId?: string,
  running = false,
): GmailEmptyState {
  if (visibleGmailMessages(inbox, applicationId).length > 0) return "visible";
  if (running) return "running";
  if (inbox.failed) return "failed";
  if (inbox.hasMore) return "more";
  if (inbox.messages.some((message) =>
    !message.ignored && message.applicationId !== null && message.applicationId !== applicationId
  )) {
    return "other";
  }
  if (inbox.messages.some((message) => message.ignored)) return "ignored";
  if (inbox.lastSuccessAt === null) return "ready";
  return "empty";
}
