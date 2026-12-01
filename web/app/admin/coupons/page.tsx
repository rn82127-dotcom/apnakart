import Link from "next/link";
import { redirect } from "next/navigation";
import { saveCoupon, toggleCoupon, verifyCoupon } from "./actions";
import { AdminShell } from "@/components/admin/AdminShell";
import { pendingCount } from "@/lib/admin";
import { StoreBadge } from "@/components/StoreBadge";
import { CheckIcon } from "@/components/icons";
import { getAdmin } from "@/lib/auth";
import { getAdminCoupons, type AdminCoupon } from "@/lib/data";
import { inr, timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<AdminCoupon["kind"], string> = { flat: "Flat ₹ off", percent: "% off", cashback: "Cashback ₹", bank: "Bank offer %" };
const istDate = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10) : "");
const expired = (c: AdminCoupon) => !!c.validUntil && new Date(c.validUntil).getTime() < Date.now();
const valueText = (c: AdminCoupon) =>
  (c.kind === "percent" || c.kind === "bank" ? `${c.value}%` : inr(c.value)) + (c.maxDiscount != null ? ` (max ${inr(c.maxDiscount)})` : "");

export default async function AdminCouponsPage(props: { searchParams: Promise<{ edit?: string; new?: string; error?: string; ok?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  const [{ coupons, stores, mock }, pending] = await Promise.all([getAdminCoupons(), pendingCount()]);
  const editing = searchParams.edit ? coupons.find((c) => String(c.id) === searchParams.edit) ?? null : null;
  const showForm = !!editing || searchParams.new === "1" || !coupons.length;
  const activeCount = coupons.filter((c) => c.active && !expired(c)).length;

  return (
    <AdminShell
      active="coupons" email={admin.email} pending={pending} mock={mock}
      title={<>Coupons &amp; Offers</>}
      subtitle={<>{activeCount} live on the site · {coupons.length} total. Only active, unexpired coupons are shown publicly.</>}
      flash={{ ok: searchParams.ok, error: searchParams.error }}
    >
        {showForm ? (
          <section className="ad-card ad-form-card">
            <div className="ad-ch">
              <h2>{editing ? "Edit coupon" : "Add coupon"}</h2>
              {(editing || coupons.length > 0) && <div className="ad-r"><Link className="ad-lnk" href="/admin/coupons">Cancel</Link></div>}
            </div>
            <form action={saveCoupon} className="ad-form">
              {editing && <input type="hidden" name="id" value={editing.id} />}
              {editing?.verifiedAt && <input type="hidden" name="verified_was" value="1" />}
              <label>Store
                <select name="store_id" defaultValue={editing?.storeId ?? stores[0]?.id} required>
                  {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              <label>Type
                <select name="kind" defaultValue={editing?.kind ?? "flat"} required>
                  {(Object.keys(KIND_LABEL) as AdminCoupon["kind"][]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </label>
              <label className="ad-wide">Title (shown on the site)
                <input name="title" defaultValue={editing?.title ?? ""} placeholder="Flat ₹50 off on orders above ₹299" required maxLength={120} />
              </label>
              <label>Code <small>(empty = no code needed)</small>
                <input name="code" defaultValue={editing?.code ?? ""} placeholder="SAVE50" maxLength={40} style={{ textTransform: "uppercase" }} />
              </label>
              <label>Value <small>(₹ for flat/cashback, % for percent/bank)</small>
                <input name="value" type="number" step="0.01" min="0.01" defaultValue={editing?.value ?? ""} required />
              </label>
              <label>Min order ₹
                <input name="min_order" type="number" step="1" min="0" defaultValue={editing?.minOrder ?? 0} />
              </label>
              <label>Max discount ₹ <small>(optional)</small>
                <input name="max_discount" type="number" step="1" min="1" defaultValue={editing?.maxDiscount ?? ""} />
              </label>
              <label>Bank <small>(bank offers)</small>
                <input name="bank" defaultValue={editing?.bank ?? ""} placeholder="HDFC credit cards" maxLength={60} />
              </label>
              <label>Valid until <small>(optional, end of day IST)</small>
                <input name="valid_until" type="date" defaultValue={istDate(editing?.validUntil ?? null)} />
              </label>
              <div className="ad-checks ad-wide">
                <label className="ad-check"><input type="checkbox" name="active" defaultChecked={editing ? editing.active : true} />Active</label>
                <label className="ad-check"><input type="checkbox" name="verified" defaultChecked={!!editing?.verifiedAt} />Verified (I checked this code works)</label>
              </div>
              <div className="ad-wide"><button className="ad-cta" type="submit">{editing ? "Save changes" : "Add coupon"}</button></div>
            </form>
          </section>
        ) : (
          <div style={{ marginBottom: 16 }}>
            <Link className="ad-cta" href="/admin/coupons?new=1">+ Add coupon</Link>
          </div>
        )}

        <section className="ad-card" style={{ marginTop: 16 }}>
          <div className="ad-ch"><h2>All coupons <small>({coupons.length})</small></h2><div className="ad-r"><Link className="ad-lnk" href="/coupons" target="_blank">View on site →</Link></div></div>
          {coupons.length ? (
            <div style={{ overflowX: "auto" }}>
              <table className="ad-q">
                <thead><tr><th>Coupon</th><th>Store</th><th>Value</th><th>Min order</th><th>Valid until</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {coupons.map((c) => (
                    <tr key={c.id}>
                      <td><b>{c.title}</b><br /><small className="ad-mono">{c.code ?? "No code"}</small>{c.bank && <small> · {c.bank}</small>}</td>
                      <td>{c.store && <StoreBadge store={c.store} size={28} className="" />}</td>
                      <td className="ad-price">{valueText(c)}</td>
                      <td>{c.minOrder ? inr(c.minOrder) : "–"}</td>
                      <td>{c.validUntil ? istDate(c.validUntil) : "No expiry"}</td>
                      <td>
                        {!c.active ? <span className="ad-pill ad-p-a">Inactive</span> : expired(c) ? <span className="ad-pill ad-p-a">Expired</span> : <span className="ad-pill ad-p-g">Live</span>}
                        {c.verifiedAt && <><br /><small className="ad-mut">Verified {timeAgo(c.verifiedAt)}</small></>}
                      </td>
                      <td>
                        <div className="ad-acts">
                          <Link className="ad-sbtn" href={`/admin/coupons?edit=${c.id}`}>Edit</Link>
                          <form action={toggleCoupon}>
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="active" value={c.active ? "0" : "1"} />
                            <button className="ad-tg" type="submit" aria-pressed={c.active} aria-label={c.active ? `Deactivate ${c.title}` : `Activate ${c.title}`} />
                          </form>
                          <form action={verifyCoupon}>
                            <input type="hidden" name="id" value={c.id} />
                            <button className="ad-ib ad-ok" type="submit" aria-label={`Mark ${c.title} verified now`} title="Mark verified now"><CheckIcon size={16} /></button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ad-empty">No coupons yet. Add the first one above; the site shows &quot;No verified coupons right now&quot; until then.</p>
          )}
        </section>
    </AdminShell>
  );
}
