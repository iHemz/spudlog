import { AppShell } from "@/components/app/AppShell";

export default function TubularsLayout({ children }: LayoutProps<"/tubulars">) {
  return <AppShell width="wide">{children}</AppShell>;
}
