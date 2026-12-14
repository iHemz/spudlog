import { OutboxStatus } from "@/components/app/OutboxStatus";
import { ReportForm } from "@/components/reports/ReportForm";
import { nextReportDefaults } from "@/lib/drilling/dailyReport";
import { demoWell } from "@/lib/drilling/demoWell";
import { PLAYGROUND_USER, Playground } from "../playground";

export default function ReportFormPlayground() {
  const { well, sections, reports } = demoWell();
  const d = nextReportDefaults(well, sections, reports);
  return (
    <Playground title="report form on the demo well">
      <div className="mb-4 flex justify-end">
        <OutboxStatus userId={PLAYGROUND_USER} />
      </div>
      <ReportForm
        userId={PLAYGROUND_USER}
        well={well}
        reports={reports}
        isEdit={false}
        sections={sections.map((s) => ({ id: s.id, label: `${s.sizeIn} in` }))}
        initial={{
          id: "00000000-0000-4000-8000-00000000e2e1",
          reportDate: d.reportDate,
          depth0600Ft: Number.NaN,
          sectionId: d.sectionId,
          mudWeightPpg: d.mudWeightPpg,
          lossesBbl: null,
          bitBha: d.bitBha,
          remarks: "",
          lines: [],
        }}
      />
    </Playground>
  );
}
