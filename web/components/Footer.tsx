import Link from "next/link";
import { Logo } from "./Logo";
import { NewsletterForm } from "./NewsletterForm";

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
              <li><Link href="/about">About Us</Link></li>
              <li><Link href="/contact">Contact</Link></li>
              <li><Link href="/privacy">Privacy Policy</Link></li>
              <li><Link href="/terms">Terms</Link></li>
              <li><Link href="/affiliate-disclosure">Affiliate Disclosure</Link></li>
            </ul>
          </div>
          <div>
            <h5>Join our newsletter</h5>
            <p style={{ fontSize: 13 }}>The best drops under ₹999, once a week.</p>
            <NewsletterForm />
          </div>
        </div>
        <div className="fb">
          <p>© {new Date().getFullYear()} ApnaKart</p>
          <p>
            Disclosure: ApnaKart earns a commission from affiliate links at no extra cost to you. Prices updated several times a day; please
            check the final price on the store.
          </p>
        </div>
      </div>
    </footer>
  );
}
