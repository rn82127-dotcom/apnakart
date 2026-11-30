import Link from "next/link";
import { CartIcon } from "./icons";

export function Logo() {
  return (
    <Link className="logo" href="/" aria-label="ApnaKart home">
      <i>
        <CartIcon />
      </i>
      <span>
        Apna<b>Kart</b>
      </span>
    </Link>
  );
}
