/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { approveOne, bulkApprove, bulkDelete, bulkReject, deleteOne, rejectOne, unlinkMatch, unlockMatch, updateProduct } from "@/app/admin/products/actions";
import { BulkBar, ConfirmButton, SubmitButton } from "./AdminClient";
import { StoreBadge } from "@/components/StoreBadge";
import { CheckIcon, EditIcon, TrashIcon, XIcon } from "@/components/icons";
import { categoryTree, type AdminCategory, type AdminProduct } from "@/lib/admin";
import { inr, timeAgo } from "@/lib/format";
import type { StoreSlug } from "@/lib/types";

const PILL: Record<string, string> = { approved: "ad-p-g", pending: "ad-p-a", rejected: "ad-p-r" };

export function withParam(back: string, key: string, value: string | null) {
  const [path, qs = ""] = back.split("?");
  const p = new URLSearchParams(qs);
  p.delete("ok");
  p.delete("error");
  if (value == null) p.delete(key);
  else p.set(key, value);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

export function CategoryOptions({ categories }: { categories: AdminCategory[] }) {
  return (
    <>
      {categoryTree(categories).map((r) => (
        <optgroup key={r.id} label={r.name}>
          <option value={r.id}>{r.name} (root)</option>
          {r.leaves.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </optgroup>
      ))}
    </>
  );
}

export function ProductTable({ rows, categories, back, editId, empty }: { rows: AdminProduct[]; categories: AdminCategory[]; back: string; editId?: string; empty: string }) {
  const catName = new Map(categories.map((c) => [c.id, c]));
  const parentName = (id: number | null) => {
    const c = id == null ? null : catName.get(id);
    if (!c) return { leaf: "Uncategorised", root: "" };
    const p = c.parentId == null ? null : catName.get(c.parentId);
    return { leaf: c.name, root: p?.name ?? "" };
  };
  return (
    <section className="ad-card ad-tcard">
      <BulkBar back={back} approve={bulkApprove} reject={bulkReject} remove={bulkDelete} />
      {rows.length ? (
        <div className="ad-tscroll">
          <table className="ad-q ad-pt">
            <thead>
              <tr><th className="ad-cb" aria-label="Select" /><th>Product</th><th>Stores · group</th><th>Category</th><th>Best price</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const best = p.offers[0];
                const cat = parentName(p.categoryId);
                const editing = editId === p.id;
                return [
                  <tr key={p.id} className={editing ? "ad-editing" : ""}>
                    <td className="ad-cb"><input type="checkbox" name="ids" value={p.id} form="bulk" aria-label={`Select ${p.title}`} /></td>
                    <td>
                      <div className="ad-pr">
                        <img src={p.imageUrl || "/img/cat-earbuds.jpg"} alt="" loading="lazy" referrerPolicy="no-referrer" />
                        <div style={{ minWidth: 0 }}>
                          <b className="ad-clamp" title={p.title}>{p.title}</b>
                          <small>{p.brand ? `${p.brand} · ` : ""}added {timeAgo(p.createdAt)}</small>
                          <small><Link className="ad-tlink" href={`/product/${p.slug}`} target="_blank">/{p.slug.length > 42 ? p.slug.slice(0, 42) + "…" : p.slug}</Link></small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="ad-stores">
                        {p.offers.map((o) => (
                          <a key={o.id} href={o.url} target="_blank" rel="noopener noreferrer" title={`${o.store} · ${o.storeProductId} · ${inr(o.price)}${o.inStock ? "" : " · out of stock"}`} className={o.inStock ? "" : "ad-oos"}>
                            <StoreBadge store={o.store as StoreSlug} size={26} className="" />
                          </a>
                        ))}
                        {!p.offers.length && <span className="ad-mut">No offers</span>}
                      </div>
                      {p.groupSize > 1 && (
                        <small className="ad-mut ad-blk" title="Same item at other stores (cross-store match group)">
                          Group of {p.groupSize}{" · "}
                          <form action={unlinkMatch} style={{ display: "inline" }}>
                            <input type="hidden" name="ids" value={p.id} /><input type="hidden" name="back" value={back} />
                            <ConfirmButton className="ad-tlink" message={`Unlink "${p.title}" from its match group? It will stay out of automatic matching.`} label={`Unlink ${p.title}`}>Unlink</ConfirmButton>
                          </form>
                        </small>
                      )}
                      {p.matchLocked && (
                        <small className="ad-mut ad-blk">
                          Matching off{" · "}
                          <form action={unlockMatch} style={{ display: "inline" }}>
                            <input type="hidden" name="ids" value={p.id} /><input type="hidden" name="back" value={back} />
                            <button className="ad-tlink" type="submit" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}>Allow matching</button>
                          </form>
                        </small>
                      )}
                    </td>
                    <td><span className="ad-cat">{cat.leaf}</span>{cat.root && <small className="ad-mut ad-blk">{cat.root}</small>}</td>
                    <td className="ad-price">{best ? inr(best.price) : "–"}{best?.mrp && best.mrp > best.price ? <s className="ad-mrp">{inr(best.mrp)}</s> : null}</td>
                    <td><span className={`ad-pill ${PILL[p.status]}`}>{p.status[0].toUpperCase() + p.status.slice(1)}</span></td>
                    <td>
                      <div className="ad-acts">
                        <Link className="ad-ib ad-v" href={editing ? withParam(back, "edit", null) : withParam(back, "edit", p.id) + `#p-${p.id}`} aria-label={`Edit ${p.title}`} title="Edit"><EditIcon size={17} /></Link>
                        {p.status !== "approved" && (
                          <form action={approveOne}><input type="hidden" name="ids" value={p.id} /><input type="hidden" name="back" value={back} /><button className="ad-ib ad-ok" aria-label={`Approve ${p.title}`} title="Approve"><CheckIcon size={17} /></button></form>
                        )}
                        {p.status !== "rejected" && (
                          <form action={rejectOne}><input type="hidden" name="ids" value={p.id} /><input type="hidden" name="back" value={back} /><button className="ad-ib ad-no" aria-label={`Reject ${p.title}`} title="Reject"><XIcon size={17} /></button></form>
                        )}
                        <form action={deleteOne}>
                          <input type="hidden" name="ids" value={p.id} /><input type="hidden" name="back" value={back} />
                          <ConfirmButton className="ad-ib ad-del" message={`Delete "${p.title}" permanently?`} label={`Delete ${p.title}`}><TrashIcon size={17} /></ConfirmButton>
                        </form>
                      </div>
                    </td>
                  </tr>,
                  editing && (
                    <tr key={p.id + "-edit"} className="ad-editrow" id={`p-${p.id}`}>
                      <td colSpan={7}>
                        <form action={updateProduct} className="ad-form ad-inline">
                          <input type="hidden" name="ids" value={p.id} />
                          <input type="hidden" name="back" value={back} />
                          <label className="ad-wide">Title<input name="title" defaultValue={p.title} required minLength={3} maxLength={300} /></label>
                          <label>Brand<input name="brand" defaultValue={p.brand ?? ""} maxLength={80} /></label>
                          <label>Category
                            <select name="category_id" defaultValue={p.categoryId ?? ""}>
                              <option value="">Uncategorised</option>
                              <CategoryOptions categories={categories} />
                            </select>
                          </label>
                          <label>Status
                            <select name="status" defaultValue={p.status}>
                              <option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
                            </select>
                          </label>
                          <label className="ad-wide">Image URL
                            <span className="ad-imgrow">
                              <img src={p.imageUrl || "/img/cat-earbuds.jpg"} alt="" referrerPolicy="no-referrer" />
                              <input name="image_url" defaultValue={p.imageUrl ?? ""} placeholder="https://…" />
                            </span>
                          </label>
                          {p.offers.length > 0 && (
                            <div className="ad-wide ad-offers">
                              {p.offers.map((o) => (
                                <span key={o.id}><StoreBadge store={o.store as StoreSlug} size={20} className="" /> {inr(o.price)}{o.mrp ? ` / MRP ${inr(o.mrp)}` : ""} · <code>{o.storeProductId}</code> · {o.inStock ? "in stock" : "out of stock"} · checked {timeAgo(o.lastCheckedAt)}</span>
                              ))}
                            </div>
                          )}
                          <div className="ad-wide ad-row-btns">
                            <SubmitButton>Save changes</SubmitButton>
                            <Link className="ad-sbtn" href={withParam(back, "edit", null)}>Cancel</Link>
                          </div>
                        </form>
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ad-empty">{empty}</p>
      )}
    </section>
  );
}

export function Pager({ back, page, pages, total, per }: { back: string; page: number; pages: number; total: number; per: number }) {
  if (total === 0) return null;
  const from = (page - 1) * per + 1;
  const to = Math.min(total, page * per);
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const href = (n: number) => withParam(withParam(back, "edit", null), "page", n === 1 ? null : String(n));
  return (
    <nav className="ad-pager" aria-label="Pagination">
      <span className="ad-mut">{from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}</span>
      <div>
        {page > 1 ? <Link href={href(page - 1)} rel="prev">‹ Prev</Link> : <span className="ad-dis">‹ Prev</span>}
        {nums.map((n, i) => (
          <span key={n} style={{ display: "contents" }}>
            {i > 0 && n - nums[i - 1] > 1 && <span className="ad-gap">…</span>}
            {n === page ? <span className="ad-cur" aria-current="page">{n}</span> : <Link href={href(n)}>{n}</Link>}
          </span>
        ))}
        {page < pages ? <Link href={href(page + 1)} rel="next">Next ›</Link> : <span className="ad-dis">Next ›</span>}
      </div>
    </nav>
  );
}
