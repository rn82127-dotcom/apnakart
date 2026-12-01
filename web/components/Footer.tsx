import Link from "next/link";
import { Logo } from "./Logo";
import { NewsletterForm } from "./NewsletterForm";
import { FacebookIcon, InstagramIcon, TelegramIcon, WhatsAppIcon } from "./icons";

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="fg">
          <div>
            <Logo variant="footer" />
            <p className="tag">Shop smart. Save more.</p>
          </div>
          <div>
            <h5>Shop</h5>
            <ul>
              <li><Link href="/#store">Price Store</Link></li>
              <li><Link href="/price-drops">Price Drops</Link></li>
              <li><Link href="/coupons">Coupons</Link></li>
              <li><Link href="/wishlist">Wishlist</Link></li>
              <li><Link href="/#categories">Categories</Link></li>
            </ul>
          </div>
          <div>
            <h5>Price Store</h5>
            <ul>
              <li><Link href="/under-199">Under ₹199</Link></li>
              <li><Link href="/under-299">Under ₹299</Link></li>
              <li><Link href="/under-499">Under ₹499</Link></li>
              <li><Link href="/under-999">Under ₹999</Link></li>
            </ul>
          </div>
          <div>
            <h5>Company</h5>
            <ul>
              <li><Link href="/">About Us</Link></li>
              <li><Link href="/">Contact</Link></li>
              <li><Link href="/">Privacy Policy</Link></li>
              <li><Link href="/">Terms</Link></li>
            </ul>
          </div>
          <div>
            <h5>Join our newsletter</h5>
            <p style={{ fontSize: 13 }}>The best drops under ₹999, once a week.</p>
            <NewsletterForm />
            <div className="soc">
              <a href="#" aria-label="WhatsApp"><WhatsAppIcon /></a>
              <a href="#" aria-label="Facebook"><FacebookIcon /></a>
              <a href="#" aria-label="Telegram"><TelegramIcon /></a>
              <a href="#" aria-label="Instagram"><InstagramIcon /></a>
            </div>
          </div>
        </div>
        <div className="fb">
          <p>© {new Date().getFullYear()} ApnaKart</p>
          <p>
            Disclosure: ApnaKart earns a commission from affiliate links at no extra cost to you. Prices update every hour; please
            check the final price on the store.
          </p>
        </div>
      </div>
    </footer>
  );
}
