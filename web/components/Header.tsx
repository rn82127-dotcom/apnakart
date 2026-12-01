import Link from "next/link";
import { Logo } from "./Logo";
import { HeaderSearch } from "./HeaderSearch";
import { TagIcon, TicketIcon, TrendIcon, UserIcon } from "./icons";
import { WishlistLink } from "./WishlistLink";
import { CategoryMenu, NavTabs } from "./HeaderNav";
import { getCategories } from "@/lib/data";

export async function Header() {
  const categories = (await getCategories()).filter((c) => c.parentId == null).map(({ slug, name, image }) => ({ slug, name, image }));
  return (
    <header className="hdr">
      <div className="wrap hdr-top">
        <Logo />
        <HeaderSearch />
        <nav className="menu" aria-label="Quick links">
          <Link href="/#store"><TagIcon /><span>Price Store</span></Link>
          <Link href="/price-drops"><TrendIcon /><span>Price Drops</span></Link>
          <Link href="/coupons"><TicketIcon /><span>Coupons</span></Link>
        </nav>
        <div className="hicons">
          <WishlistLink />
          <Link href="/wishlist" className="hic hic-acc" aria-label="Account: your saved products (no sign-in needed)">
            <UserIcon size={20} />
            <span>Account</span>
          </Link>
          <WishlistLink variant="cart" />
        </div>
      </div>
      <div className="wrap hdr-nav">
        <CategoryMenu categories={categories} />
        <NavTabs />
      </div>
    </header>
  );
}
