import { AppHeader } from "@/components/app/AppHeader";

export default function WellsLayout({ children }: LayoutProps<"/wells">) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
