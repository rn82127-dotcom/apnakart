import Link from "next/link";
import { Logo } from "./Logo";
import { HeaderSearch } from "./HeaderSearch";
import { TagIcon, TicketIcon, TrendIcon } from "./icons";
import { WishlistLink } from "./WishlistLink";

export function Header() {
  return (
    <header className="hdr">
      <div className="wrap">
        <Logo />
        <HeaderSearch />
        <nav className="menu" aria-label="Main">
          <Link href="/#store"><TagIcon /><span>Price Store</span></Link>
          <Link href="/price-drops"><TrendIcon /><span>Price Drops</span></Link>
          <Link href="/coupons"><TicketIcon /><span>Coupons</span></Link>
          <WishlistLink />
        </nav>
        <Link className="bell" href="/#alert" aria-label="3 notifications">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/bell3d.png" alt="" width={40} height={40} />
          <span>3</span>
        </Link>
        <div className="avatar" aria-label="Account">P</div>
      </div>
    </header>
  );
}
