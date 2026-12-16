"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { TeamIcon, TubularsIcon, WellsIcon } from "./Icons";

const ITEMS: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/wells", label: "Wells", icon: <WellsIcon /> },
  { href: "/tubulars", label: "Tubulars", icon: <TubularsIcon /> },
  { href: "/team", label: "Team", icon: <TeamIcon /> },
];

/**
 * The app's main sections. A row on phones, an icon rail on tablets and a
 * labelled rail on desktops. `pathname` is null while it streams in.
 */
export function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <ul className="flex gap-1 md:flex-col">
      {ITEMS.map((item) => {
        const current = pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              title={item.label}
              className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm md:justify-center md:px-0 lg:justify-start lg:px-3 ${
                current ? "bg-ink-hover font-semibold text-white" : "text-ink-muted hover:bg-ink-hover hover:text-white"
              }`}
            >
              {item.icon}
              <span className="md:sr-only lg:not-sr-only">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}
