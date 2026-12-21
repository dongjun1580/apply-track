import Link from "next/link";
import { isUuid } from "@/lib/application-response";
import { extractionListHref } from "@/lib/document-extraction-query";

export default function ExtractionEntryLink({ versionId }: { versionId: string | null | undefined }) {
  if (!isUuid(versionId)) return null;
  return <Link href={extractionListHref(versionId)}>이 버전 내용 읽기</Link>;
}
