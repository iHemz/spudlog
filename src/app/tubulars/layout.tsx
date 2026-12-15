import { AppHeader } from "@/components/app/AppHeader";

export default function TubularsLayout({ children }: LayoutProps<"/tubulars">) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {children}
      </main>
    </>
  );
}
