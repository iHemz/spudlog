import { CardGridSkeleton, DashboardSkeleton, FormSkeleton, TableSkeleton } from "@/components/app/Skeletons";
import { Playground } from "../playground";

/** Every loading skeleton, held still on one page, to look at and to test. */
export default function SkeletonsPlayground() {
  return (
    <Playground title="loading skeletons">
      <div className="space-y-12">
        <DashboardSkeleton label="Loading well…" />
        <CardGridSkeleton label="Loading wells…" />
        <TableSkeleton label="Loading costs…" title tabs stats={4} />
        <FormSkeleton label="Loading the report form…" title sections={2} />
      </div>
    </Playground>
  );
}
