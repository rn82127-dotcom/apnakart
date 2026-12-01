import Link from "next/link";
import { Logo } from "./Logo";
import { NewsletterForm } from "./NewsletterForm";
import { FacebookIcon, InstagramIcon, TelegramIcon, XLogoIcon, YouTubeIcon, HeartFillIcon } from "./icons";

const SOCIAL = [
  { label: "Facebook", Icon: FacebookIcon },
  { label: "YouTube", Icon: YouTubeIcon },
  { label: "Instagram", Icon: InstagramIcon },
  { label: "X", Icon: XLogoIcon },
  { label: "Telegram", Icon: TelegramIcon },
];

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="fg">
          <div className="f-brand">
            <Logo variant="footer" />
            <p className="tag">Your one-stop destination for best deals and amazing products.</p>
            {/* Social profiles are not set up yet: icons only, no dead links. */}
            <div className="soc" aria-label="Social media (coming soon)">
              {SOCIAL.map(({ label, Icon }) => (
                <span key={label} role="img" aria-label={`${label} (coming soon)`} title={`${label} (coming soon)`}><Icon size={18} /></span>
              ))}
            </div>
          </div>
          <div>
            <h5>Shop</h5>
            <ul>
              <li><Link href="/categories">All Categories</Link></li>
              <li><Link href="/price-drops">Deals</Link></li>
              <li><Link href="/under-999?sort=pop#listing">Best Sellers</Link></li>
              <li><Link href="/under-999?sort=new#listing">New Arrivals</Link></li>
              <li><Link href="/price-drops?sort=disc#listing">Flash Sale</Link></li>
              <li><Link href="/coupons">Coupons</Link></li>
            </ul>
          </div>
          <div>
            <h5>Price Store</h5>
            <ul>
              <li><Link href="/under-199">Under ₹199</Link></li>
              <li><Link href="/under-299">Under ₹299</Link></li>
              <li><Link href="/under-499">Under ₹499</Link></li>
              <li><Link href="/under-999">Under ₹999</Link></li>
              <li><Link href="/wishlist">Wishlist</Link></li>
            </ul>
          </div>
          <div>
            <h5>Company</h5>
            <ul>
              <li><Link href="/about">About Us</Link></li>
              <li><Link href="/contact">Contact Us</Link></li>
              <li><Link href="/privacy">Privacy Policy</Link></li>
              <li><Link href="/terms">Terms &amp; Conditions</Link></li>
              <li><Link href="/affiliate-disclosure">Affiliate Disclosure</Link></li>
            </ul>
          </div>
          <div className="f-nl">
            <h5>Join our newsletter</h5>
            <p className="f-nl-t">Subscribe to get the latest deals and offers!</p>
            <NewsletterForm />
          </div>
        </div>
        <p className="f-disc">
          ApnaKart earns a commission from affiliate links at no extra cost to you. Prices update several times a day; please check the final price on the store.
        </p>
        <div className="fb">
          <p>© {new Date().getFullYear()} ApnaKart. All Rights Reserved.</p>
          <p>
            Made with <HeartFillIcon size={12} className="fb-heart" /> in India <span aria-hidden="true">|</span> <Link href="/privacy">Privacy Policy</Link>{" "}
            <span aria-hidden="true">|</span> <Link href="/terms">Terms &amp; Conditions</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
