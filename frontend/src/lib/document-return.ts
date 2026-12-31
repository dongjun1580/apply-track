import { isUuid } from "./application-response.ts";
import { isDocumentKind, type DocumentKind } from "./document-response.ts";
import {
  applicationsHref, parseListQuery, uiListSearch, UI_LIST_DEFAULTS, type PageSearchParams,
} from "./application-list-query.ts";

export type DocumentReturn = {
  applicationId: string;
  kind: DocumentKind;
  sourcesHref: string;
  listHref: string;
  documentsHref: string;
};

export function parseDocumentReturn(raw: PageSearchParams): DocumentReturn | null {
  const { applicationId, kind, list } = raw;
  if (!isUuid(applicationId) || !isDocumentKind(kind)) return null;
  const parsed = parseListQuery(new URLSearchParams(typeof list === "string" ? list : ""), UI_LIST_DEFAULTS);
  const query = parsed.ok ? parsed.query : UI_LIST_DEFAULTS;
  const filters = uiListSearch(query);
  const params = new URLSearchParams({ applicationId, kind });
  if (filters) params.set("list", filters);
  const sources = "/applications/" + applicationId + "/preparation/sources";
  return {
    applicationId, kind, listHref: applicationsHref(query),
    documentsHref: "/documents?" + params,
    sourcesHref: filters ? sources + "?" + new URLSearchParams({ list: filters }) : sources,
  };
}

export function withDocumentReturn(href: string, context: DocumentReturn | null): string {
  if (!context || !(href.startsWith("/document-versions/") || href.startsWith("/extractions/"))) return href;
  const url = new URL(href, "http://app.invalid");
  const params = new URL(context.documentsHref, url.origin).searchParams;
  for (const [key, value] of params) url.searchParams.set(key, value);
  return url.pathname + url.search + url.hash;
}
