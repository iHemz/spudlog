import { AppShell } from "@/components/app/AppShell";

export default function TeamLayout({ children }: LayoutProps<"/team">) {
  return <AppShell width="narrow">{children}</AppShell>;
}
