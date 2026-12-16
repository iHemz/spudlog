import type { ReactNode } from "react";

/**
 * Loading placeholders shaped like the page that is coming, so the layout
 * doesn't jump when the data streams in. The pulse stops for people who ask
 * for reduced motion, and screen readers hear the label, not the blocks.
 * Plain markup with no hooks: usable as a Suspense fallback anywhere.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`block rounded-md bg-slate-200 motion-safe:animate-pulse ${className}`} />;
}

function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

const card = "rounded-xl border border-slate-200 bg-white p-4 md:p-5";

/** Breadcrumb, page title and an action or two. */
function TitleBlock({ actions = 1 }: { actions?: number }) {
  return (
    <div className="mb-5 space-y-3">
      <Skeleton className="h-4 w-24" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Skeleton className="h-8 w-56 max-w-full" />
        {actions > 0 && (
          <div className="flex gap-2">
            {Array.from({ length: actions }, (_, i) => (
              <Skeleton key={i} className="h-10 w-28 rounded-lg" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** The segmented tab bar of the cost and pipe screens. */
function TabsBlock() {
  return <Skeleton className="mb-5 h-11 w-full max-w-xl rounded-lg" />;
}

function StatTiles({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${card} space-y-3`}>
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-1.5 w-full rounded-full" />
          <Skeleton className="h-3 w-32 max-w-full" />
        </div>
      ))}
    </div>
  );
}

function TableBlock({ rows, cols }: { rows: number; cols: number }) {
  return (
    <div className={`${card} overflow-hidden p-0 md:p-0`}>
      <div className="flex items-center justify-between gap-3 px-4 py-4 md:px-5">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="border-y border-slate-200 bg-slate-50 px-4 py-3 md:px-5">
        <Row cols={cols} head />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="px-4 py-3.5 md:px-5">
            <Row cols={cols} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** One table row: a wide first column, the rest short and right-aligned like figures. */
function Row({ cols, head = false }: { cols: number; head?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className={`${head ? "h-3" : "h-4"} w-28 flex-none`} />
      {Array.from({ length: cols - 1 }, (_, j) => (
        <Skeleton
          key={j}
          className={`${head ? "h-3" : "h-4"} ml-auto w-16 ${j >= 2 ? "hidden sm:block" : ""} ${j >= 4 ? "md:hidden lg:block" : ""}`}
        />
      ))}
    </div>
  );
}

/** The well dashboard: title, four tiles, the depth chart, two NPT cards, a table. */
export function DashboardSkeleton({ label = "Loading the well…" }: { label?: string }) {
  return (
    <Loading label={label}>
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <StatTiles count={4} />
        <div className={`${card} space-y-4`}>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-64 w-full rounded-lg md:h-72" />
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className={`${card} space-y-4`}>
              <Skeleton className="h-5 w-32" />
              {[80, 55, 35].map((w) => (
                <div key={w} className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-2 rounded-full" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <TableBlock rows={4} cols={4} />
      </div>
    </Loading>
  );
}

/** A list or ledger page. `title` and `tabs` draw what the page puts above its table. */
export function TableSkeleton({
  label,
  rows = 6,
  cols = 5,
  title = false,
  tabs = false,
  stats = 0,
}: {
  label: string;
  rows?: number;
  cols?: number;
  title?: boolean;
  tabs?: boolean;
  stats?: number;
}) {
  return (
    <Loading label={label}>
      {title && <TitleBlock />}
      {tabs && <TabsBlock />}
      <div className="space-y-5">
        {stats > 0 && <StatTiles count={stats} />}
        <TableBlock rows={rows} cols={cols} />
      </div>
    </Loading>
  );
}

/** The wells list: a grid of well cards. */
export function CardGridSkeleton({ label, cards = 3 }: { label: string; cards?: number }) {
  return (
    <Loading label={label}>
      <TitleBlock />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className={`${card} space-y-3`}>
            <div className="flex justify-between gap-3">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-4 w-48 max-w-full" />
            <Skeleton className="mt-4 h-1.5 w-full rounded-full" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** A form page: sections of labelled fields, then the save button. */
export function FormSkeleton({
  label,
  sections = 2,
  fields = 6,
  title = false,
  tabs = false,
}: {
  label: string;
  sections?: number;
  fields?: number;
  title?: boolean;
  tabs?: boolean;
}) {
  return (
    <Loading label={label}>
      {title && <TitleBlock actions={0} />}
      {tabs && <TabsBlock />}
      <div className="space-y-6">
        {Array.from({ length: sections }, (_, i) => (
          <div key={i} className={card}>
            <Skeleton className="mb-5 h-5 w-40" />
            <div className="grid gap-4 sm:grid-cols-3">
              {Array.from({ length: fields }, (_, j) => (
                <div key={j} className="space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-11 w-full rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        ))}
        <Skeleton className="h-12 w-full rounded-lg sm:w-40" />
      </div>
    </Loading>
  );
}
