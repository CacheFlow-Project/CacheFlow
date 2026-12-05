import { redirect } from "next/navigation";

// Adresa veche: lecțiile primesc acum nivelul din URL (#5). Rămâne pentru linkurile existente.
export default function LectiePage() {
  redirect("/nivel");
}
