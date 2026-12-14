import { ReportImport } from "@/components/reports/ReportImport";
import { demoWell } from "@/lib/drilling/demoWell";
import { PLAYGROUND_USER, Playground } from "../playground";

export default function ReportImportPlayground() {
  const { well, sections, reports } = demoWell();
  return (
    <Playground title="CSV import on the demo well">
      <ReportImport userId={PLAYGROUND_USER} well={well} reports={reports} sections={sections} />
    </Playground>
  );
}
