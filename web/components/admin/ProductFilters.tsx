import Link from "next/link";
import { SearchIcon } from "@/components/icons";
import { categoryTree, type AdminCategory, type AdminStore } from "@/lib/admin";

/** GET filter bar for product lists (search, store, category, status). */
export function ProductFilters({
  action, q, store, cat, status, stores, categories, showStatus = true,
}: {
  action: string; q?: string; store?: string; cat?: string; status?: string; stores: AdminStore[]; categories: AdminCategory[]; showStatus?: boolean;
}) {
  const active = !!(q || store || cat || (showStatus && status));
  return (
    <form className="ad-card ad-filters" action={action} method="get" role="search">
      <label className="ad-search ad-fsearch">
        <SearchIcon size={20} />
        <input name="q" defaultValue={q} placeholder="Search title, brand, slug, store product id…" aria-label="Search products" />
      </label>
      <select name="store" defaultValue={store ?? ""} aria-label="Store">
        <option value="">All stores</option>
        {stores.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}
      </select>
      <select name="cat" defaultValue={cat ?? ""} aria-label="Category">
        <option value="">All categories</option>
        <option value="none">Uncategorised</option>
        {categoryTree(categories).map((r) => (
          <optgroup key={r.id} label={r.name}>
            <option value={r.slug}>All {r.name}</option>
            {r.leaves.map((l) => <option key={l.id} value={l.slug}>{l.name}</option>)}
          </optgroup>
        ))}
      </select>
      {showStatus && (
        <select name="status" defaultValue={status ?? ""} aria-label="Status">
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      )}
      <button className="ad-cta" type="submit">Filter</button>
      {active && <Link className="ad-lnk" href={action}>Reset</Link>}
    </form>
  );
}
