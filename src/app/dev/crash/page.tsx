import { Playground } from "../playground";
import { CrashButton } from "./CrashButton";

/** Throws a lost-connection error on demand, to test the app's crash screen. */
export default function CrashPlayground() {
  return (
    <Playground title="crash screen">
      <CrashButton />
    </Playground>
  );
}
