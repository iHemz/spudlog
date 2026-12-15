import { ItemCatalogue } from "@/components/tubulars/ItemCatalogue";
import { demoItems } from "@/lib/tubulars/demoItems";
import { Playground } from "../playground";

/** The pipe catalogue on the demo items. Saving needs a signed-in user, so tests stop before it. */
export default function TubularsPlayground() {
  return (
    <Playground title="Pipe catalogue">
      <ItemCatalogue items={demoItems()} canEdit />
    </Playground>
  );
}
