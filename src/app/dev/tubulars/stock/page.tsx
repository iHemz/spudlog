import { MovementsView } from "@/components/tubulars/MovementsView";
import { StockImportView } from "@/components/tubulars/StockImportView";
import { StockView } from "@/components/tubulars/StockView";
import { demoItems } from "@/lib/tubulars/demoItems";
import { demoLocations, demoMovements } from "@/lib/tubulars/demoStock";
import { locationChoices, stockLevels } from "@/lib/tubulars/stock";
import { Playground } from "../../playground";

/** Stock, movements and the stock import on the demo yard. Saving needs a signed-in user, so tests stop before it. */
export default function StockPlayground() {
  const items = demoItems();
  const locations = demoLocations();
  const movements = demoMovements();
  const wells = [
    { id: "00000000-0000-4000-8000-000000000001", name: "Demo-7" },
    { id: "00000000-0000-4000-8000-000000000002", name: "Demo-8" },
  ];
  const levels = stockLevels(movements);
  const choices = locationChoices(locations, wells);
  return (
    <Playground title="Pipe stock, movements and import">
      <div className="space-y-10">
        <section data-testid="stock">
          <StockView items={items} locations={locations} levels={levels} />
        </section>
        <section data-testid="movements">
          <MovementsView
            items={items}
            choices={choices}
            locations={locations}
            movements={movements}
            levels={levels}
            canEdit
          />
        </section>
        <section data-testid="import">
          <StockImportView
            items={items}
            locations={locations}
            choices={choices}
            wells={wells}
            levels={levels}
            canEdit
          />
        </section>
      </div>
    </Playground>
  );
}
