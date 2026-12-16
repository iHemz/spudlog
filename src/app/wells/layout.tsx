import { AppShell } from "@/components/app/AppShell";

export default function WellsLayout({ children }: LayoutProps<"/wells">) {
  return <AppShell width="wide">{children}</AppShell>;
}
