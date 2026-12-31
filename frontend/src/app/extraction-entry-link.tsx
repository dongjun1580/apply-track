"use client";

import { useParams, usePathname, useSearchParams } from "next/navigation";
import { parseDocumentReturn, withDocumentReturn } from "@/lib/document-return";
import type { DocumentKind } from "@/lib/document-response";
import Link from "next/link";
import { isUuid } from "@/lib/application-response";
import { extractionListHref } from "@/lib/document-extraction-query";

export function useDocumentContext() {
  const pathname = usePathname();
  const { id } = useParams();
  const params = useSearchParams();
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key) ?? undefined : undefined;
  const list = single("list");
  return (kind?: DocumentKind) => {
    if (pathname === "/documents") {
      return parseDocumentReturn({ applicationId: single("applicationId"), kind: single("kind"), list });
    }
    return pathname === `/applications/${id}/preparation/sources`
      ? parseDocumentReturn({ applicationId: id, kind, list }) : null;
  };
}

export default function ExtractionEntryLink({ versionId, kind, newTab }: {
  versionId: string | null | undefined;
  kind?: DocumentKind;
  newTab?: boolean;
}) {
  const context = useDocumentContext()(kind);
  if (!isUuid(versionId)) return null;
  const href = withDocumentReturn(extractionListHref(versionId), context);
  if (newTab) return <a href={href} target="_blank" rel="noopener noreferrer">이 버전 내용 읽기 (새 탭)</a>;
  return <Link href={href}>이 버전 내용 읽기</Link>;
}
