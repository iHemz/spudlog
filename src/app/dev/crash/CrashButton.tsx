"use client";

import { useState } from "react";

export function CrashButton() {
  const [crash, setCrash] = useState(false);
  // Safari's wording for a fetch that failed for lack of a connection.
  if (crash) throw new TypeError("Load failed");
  return (
    <button type="button" onClick={() => setCrash(true)} className="rounded-md border px-3 py-2">
      Lose the connection
    </button>
  );
}
