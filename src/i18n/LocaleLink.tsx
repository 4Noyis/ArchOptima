"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useI18n } from "./context";
import { hrefFor } from "./core";

/** Etkin dilde kalan iç bağlantı: href dilsiz yazılır ("/resources"). */
export function LocaleLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  return <Link href={hrefFor(useI18n().lang, href)} {...rest} />;
}
