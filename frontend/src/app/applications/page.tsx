import Link from "next/link";
import ApplicationView from "./application-view";

export default function Applications() {
  return <main className="shell"><Link href="/">Apply Track</Link><h1>지원 목록</h1><p className="nav-links"><Link href="/applications/new">새 지원 등록</Link> <Link href="/documents">기본 서류</Link></p><ApplicationView /></main>;
}
