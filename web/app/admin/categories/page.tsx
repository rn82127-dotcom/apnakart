import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { ConfirmButton, SubmitButton } from "@/components/admin/AdminClient";
import { TrashIcon } from "@/components/icons";
import { addLeaf, deleteLeaf, saveCategory } from "./actions";
import { categoryTree, getCategoryCounts, getRefData, pendingCount, requireAdminPage, type AdminCategory } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Categories" };

export default async function AdminCategoriesPage(props: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const [refs, counts, pending] = await Promise.all([getRefData(), getCategoryCounts(), pendingCount()]);
  const tree = categoryTree(refs.categories);
  const roots = tree.map((r) => ({ id: r.id, name: r.name }));
  const total = (c: AdminCategory) => counts.get(c.id)?.products ?? 0;

  return (
    <AdminShell
      active="categories" email={admin.email} pending={pending} mock={refs.mock}
      title="Category Mapping"
      subtitle={<>{tree.length} root categories · {refs.categories.length - tree.length} leaves. The search query is what the scraper searches on each store for that leaf.</>}
      flash={searchParams}
    >
      <nav className="ad-chips" aria-label="Jump to category">
        {tree.map((r) => <a key={r.id} href={`#cat-${r.id}`}>{r.name}<small>{r.leaves.length}</small></a>)}
      </nav>
      {tree.map((r) => {
        const rootCount = total(r) + r.leaves.reduce((s, l) => s + total(l), 0);
        return (
          <section className="ad-card ad-catcard" key={r.id} id={`cat-${r.id}`}>
            <form action={saveCategory} className="ad-catroot">
              <input type="hidden" name="id" value={r.id} />
              <div className="ad-catname">
                {r.imageUrl && <img src={r.imageUrl} alt="" />}
                <div>
                  <small className="ad-mut">Root · <Link className="ad-tlink" href={`/category/${r.slug}`} target="_blank">/{r.slug}</Link> · {rootCount.toLocaleString("en-IN")} products</small>
                  <input name="name" defaultValue={r.name} aria-label={`${r.name} name`} className="ad-in ad-in-h" required />
                </div>
              </div>
              <label className="ad-fl">Search query<input className="ad-in" name="search_query" defaultValue={r.searchQuery ?? ""} placeholder="(leaves are searched)" /></label>
              <label className="ad-fl ad-fl-s">Sort<input className="ad-in" name="sort" type="number" min={0} max={999} defaultValue={r.sort} /></label>
              <SubmitButton className="ad-sbtn">Save</SubmitButton>
            </form>

            <div className="ad-cathead"><span>Leaf name</span><span>Slug</span><span>Search query</span><span>Sort</span><span>Parent</span><span>Products</span><span /></div>
            {r.leaves.map((l) => (
              <form action={saveCategory} className="ad-catrow" key={l.id} id={`cat-${l.id}`}>
                <input type="hidden" name="id" value={l.id} />
                <input className="ad-in" name="name" defaultValue={l.name} aria-label="Name" required />
                <Link className="ad-tlink ad-slug" href={`/category/${l.slug}`} target="_blank">{l.slug}</Link>
                <input className="ad-in" name="search_query" defaultValue={l.searchQuery ?? ""} aria-label="Search query" />
                <input className="ad-in" name="sort" type="number" min={0} max={999} defaultValue={l.sort} aria-label="Sort" />
                <select className="ad-in" name="parent_id" defaultValue={l.parentId ?? ""} aria-label="Parent">
                  {roots.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <span className="ad-num">{total(l).toLocaleString("en-IN")}</span>
                <span className="ad-acts">
                  <SubmitButton className="ad-sbtn">Save</SubmitButton>
                  <ConfirmButton
                    formAction={deleteLeaf} className="ad-ib ad-del" label={`Remove ${l.name}`}
                    message={`Remove "${l.name}"? Its ${total(l)} products move to ${r.name}.`}
                  ><TrashIcon size={17} /></ConfirmButton>
                </span>
              </form>
            ))}
            {!r.leaves.length && <p className="ad-empty">No leaves yet.</p>}

            <form action={addLeaf} className="ad-catrow ad-catadd">
              <input type="hidden" name="parent_id" value={r.id} />
              <input className="ad-in" name="name" placeholder="New leaf name" aria-label="New leaf name" required />
              <input className="ad-in" name="slug" placeholder="new-leaf-slug" aria-label="New leaf slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" />
              <input className="ad-in" name="search_query" placeholder="store search query" aria-label="New leaf search query" />
              <input className="ad-in" name="sort" type="number" min={0} max={999} defaultValue={r.leaves.length + 1} aria-label="New leaf sort" />
              <span className="ad-mut">{r.name}</span>
              <span />
              <span className="ad-acts"><SubmitButton className="ad-cta ad-cta-sm" busy="Adding…">+ Add leaf</SubmitButton></span>
            </form>
          </section>
        );
      })}
    </AdminShell>
  );
}
