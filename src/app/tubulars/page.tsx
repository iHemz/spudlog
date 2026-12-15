import { redirect } from "next/navigation";

/** The stock view comes next; until then Tubulars opens on the catalogue. */
export default function TubularsPage() {
  redirect("/tubulars/catalogue");
}
