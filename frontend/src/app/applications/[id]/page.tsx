import Link from "next/link";
import ApplicationView from "../application-view";

export default async function ApplicationDetail({params}:{params:Promise<{id:string}>}) {
  const {id} = await params;
  return <main className="shell"><Link href="/applications">지원 목록</Link><h1>지원 상세</h1><ApplicationView id={id}/></main>;
}
