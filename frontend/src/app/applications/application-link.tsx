"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useCallback, type ComponentProps } from "react";
import { applicationNavigationHref } from "@/lib/application-list-query";

export function useApplicationHref() {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return useCallback((href: string) => applicationNavigationHref(id, pathname, search, href),
    [id, pathname, search]);
}

export default function ApplicationLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const applicationHref = useApplicationHref();
  return <Link {...props} href={applicationHref(href)} />;
}
