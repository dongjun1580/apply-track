import Link from "next/link";
import { parseUiTrashSearchParams, type PageSearchParams } from "@/lib/application-trash-query";
import TrashList, { InvalidTrashList } from "./trash-list";

export const dynamic = "force-dynamic";

export default async function TrashPage({ searchParams }: { searchParams: Promise<PageSearchParams> }) {
  const parsed = parseUiTrashSearchParams(await searchParams);
  return <main className="shell">
    <Link href="/">Apply Track</Link>
    <h1>휴지통</h1>
    <p className="nav-links">
      <Link href="/applications">지원 목록</Link>
    </p>
    <p className="intro">휴지통으로 옮긴 지원을 확인하고 복구합니다. 영구 삭제는 제공하지 않습니다.</p>
    {parsed.ok ? <TrashList query={parsed.query} /> : <InvalidTrashList />}
  </main>;
}
