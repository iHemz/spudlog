import Link from "next/link";
import { Playground } from "../playground";

/** In-app links to dynamic pages, like the wells list, for offline navigation tests. */
export default function LinksPlayground() {
  return (
    <Playground title="links to dynamic pages">
      <ul className="space-y-2 underline">
        <li>
          <Link href="/dev/report-form">Report form</Link>
        </li>
        <li>
          <Link href="/dev/report-import">Import</Link>
        </li>
      </ul>
    </Playground>
  );
}
