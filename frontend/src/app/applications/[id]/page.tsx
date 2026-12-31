import Link from "next/link";
import ApplicationView from "../application-view";
import { notFound } from "next/navigation";
import { isUuid } from "@/lib/application-response";
import { listReturnHref, type PageSearchParams } from "@/lib/application-list-query";

export default async function ApplicationDetail({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<PageSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const listHref = listReturnHref(await searchParams);
  return <main className="shell">
    <Link href={listHref}>지원 목록</Link>
    <h1>지원 상세</h1>
    <ApplicationView id={id} listHref={listHref} />
  </main>;
}
