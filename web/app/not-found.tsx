import Link from "next/link";
import { SiteShell } from "@/components/SiteShell";

export default function NotFound() {
  return (
    <SiteShell>
      <div className="wrap page-head" style={{ padding: "60px 20px", textAlign: "center" }}>
        <h1>Page not found</h1>
        <p style={{ margin: "10px auto 24px" }}>This product or page is no longer available.</p>
        <Link className="btn-saf" href="/">Back to deals</Link>
      </div>
    </SiteShell>
  );
}
