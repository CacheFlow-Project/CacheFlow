import { redirect } from "next/navigation";

// Adresa veche: pasul primește acum nivelul din URL (#114). Rămâne pentru linkurile existente.
export default function InstrumentePage() {
  redirect("/nivel");
}
