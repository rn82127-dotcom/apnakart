import { AdminShell } from "@/components/admin/AdminShell";
import { SubmitButton } from "@/components/admin/AdminClient";
import { ClockIcon, PulseIcon, ShieldCheckIcon, TagIcon } from "@/components/icons";
import { saveSettings } from "./actions";
import { categoryTree, getDeliveryRulesAdmin, getRefData, getSettings, pendingCount, requireAdminPage } from "@/lib/admin";
import { timeAgo } from "@/lib/format";
import { PROVIDERS, readAffiliateSettings } from "@/lib/affiliate";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const STORE_NAMES: Record<string, string> = { flipkart: "Flipkart", shopsy: "Shopsy", jiomart: "JioMart", snapdeal: "Snapdeal" };

export default async function AdminSettingsPage(props: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const [s, refs, pending, delivery, aff] = await Promise.all([getSettings(), getRefData(), pendingCount(), getDeliveryRulesAdmin(), readAffiliateSettings()]);
  const roots = categoryTree(refs.categories);
  const othersHours = Math.round((s.refresh.others / 60) * 10) / 10;
  const stamp = (k: string) => (s.updatedAt[k] ? `Updated ${timeAgo(s.updatedAt[k])}` : "Default");

  return (
    <AdminShell
      active="settings" email={admin.email} pending={pending} mock={refs.mock}
      title="Settings"
      subtitle="Stored in the settings table. The scraper and refresh jobs read these values."
      flash={searchParams}
    >
      <form action={saveSettings} className="ad-set">
        <section className="ad-card">
          <div className="ad-ch">
            <div className="ad-tile ad-t-blue ad-tile-sm"><ClockIcon size={22} style={{ color: "#fff" }} /></div>
            <h2>Auto-refresh interval</h2>
            <div className="ad-r ad-mut">{stamp("refresh_interval_minutes")}</div>
          </div>
          <div className="ad-form">
            <label>Popular categories <small>every N minutes (default 60)</small>
              <input name="popular_minutes" type="number" min={15} max={720} step={5} defaultValue={s.refresh.popular} required />
            </label>
            <label>Other categories <small>every N hours (6–12 recommended)</small>
              <input name="others_hours" type="number" min={1} max={48} step={0.5} defaultValue={othersHours} required />
            </label>
            <fieldset className="ad-wide ad-fs">
              <legend>Popular categories <small>(refreshed on the faster interval)</small></legend>
              <div className="ad-checkgrid">
                {roots.map((r) => (
                  <label key={r.id} className="ad-chk"><input type="checkbox" name="popular_categories" value={r.slug} defaultChecked={s.popularCategories.includes(r.slug)} />{r.name}</label>
                ))}
              </div>
            </fieldset>
          </div>
        </section>

        <section className="ad-card">
          <div className="ad-ch">
            <div className="ad-tile ad-t-pu ad-tile-sm"><ShieldCheckIcon size={22} style={{ color: "#fff" }} /></div>
            <h2>Auto-approve</h2>
            <div className="ad-r ad-mut">{stamp("auto_approve")}</div>
          </div>
          <div className="ad-form">
            <label className="ad-chk ad-wide ad-switch">
              <input type="checkbox" name="auto_approve" defaultChecked={s.autoApprove.enabled} />
              <span><b>Auto-approve new products that pass the rule</b><small>Rule: price ₹999 or less, has an image, title longer than 15 characters, valid category. Everything else waits in the approval queue. Off: every new product waits.</small></span>
            </label>
          </div>
        </section>

        <section className="ad-card">
          <div className="ad-ch">
            <div className="ad-tile ad-t-blue ad-tile-sm"><ClockIcon size={22} style={{ color: "#fff" }} /></div>
            <h2>Freshness &amp; price drops</h2>
            <div className="ad-r ad-mut">{stamp("price_drops")}</div>
          </div>
          <div className="ad-form">
            <label>Hide stale prices after <small>hours since last check (default 72)</small>
              <input name="stale_hours" type="number" min={12} max={336} defaultValue={s.freshness.staleHours} required />
            </label>
            <label>Price drop window <small>hours (default 48)</small>
              <input name="drop_window_hours" type="number" min={6} max={336} defaultValue={s.priceDrops.windowHours} required />
            </label>
            <label>Minimum price drop <small>% (default 5)</small>
              <input name="drop_min_pct" type="number" min={0} max={90} step={0.5} defaultValue={s.priceDrops.minPct} required />
            </label>
          </div>
        </section>

        <section className="ad-card">
          <div className="ad-ch">
            <div className="ad-tile ad-t-pu ad-tile-sm"><TagIcon size={22} style={{ color: "#fff" }} /></div>
            <h2>Delivery charges</h2>
            <div className="ad-r ad-mut">Estimates shown as &quot;Est. final price&quot; in Compare Prices</div>
          </div>
          <div className="ad-form">
            {refs.stores.map((st) => {
              const r = delivery.get(st.id);
              return [
                <label key={`f${st.id}`}>{st.name} delivery fee <small>₹ below the free limit (blank = unknown)</small>
                  <input name={`del_fee_${st.slug}`} type="number" min={0} max={999} defaultValue={r?.fee ?? ""} />
                </label>,
                <label key={`a${st.id}`}>{st.name} free delivery above <small>₹ order value (blank = never free)</small>
                  <input name={`del_free_${st.slug}`} type="number" min={0} max={100000} defaultValue={r?.freeAbove ?? ""} />
                </label>,
              ];
            })}
          </div>
        </section>

        <section className="ad-card">
          <div className="ad-ch">
            <div className="ad-tile ad-t-gr ad-tile-sm"><TagIcon size={22} style={{ color: "#fff" }} /></div>
            <h2>Affiliate links</h2>
            <div className="ad-r ad-mut">{aff.updatedAt ? `Updated ${timeAgo(aff.updatedAt)}` : "Default"}</div>
          </div>
          <div className="ad-form">
            {refs.stores.map((st) => (
              <label key={`aff${st.id}`}>{st.name} <small>network used by /go</small>
                <select name={`aff_${st.slug}`} defaultValue={aff.cfg.stores[st.slug] ?? "none"}>
                  {PROVIDERS.map((p) => <option key={p} value={p}>{p === "none" ? "None (plain store link)" : p[0].toUpperCase() + p.slice(1)}</option>)}
                </select>
              </label>
            ))}
            <label className="ad-wide">INRDeals link template <small>https link with {"{url}"} where the store link goes (blank until approved)</small>
              <input name="aff_inrdeals_template" defaultValue={aff.cfg.inrdeals.template} placeholder="Optional. Empty = built-in linkinr.com link (campaign + inventory Ag0UBR)" />
            </label>
            <label className="ad-wide">Admitad link template <small>https deeplink with {"{url}"} (blank until approved)</small>
              <input name="aff_admitad_template" defaultValue={aff.cfg.admitad.template} placeholder="https://ad.admitad.com/g/XXXX/?ulp={url}" />
            </label>
            {refs.stores.map((st) => (
              <label key={`adl${st.id}`}>{st.name} Admitad deeplink <small>from the programme's Deeplink tool (…/g/ID/), blank if not joined</small>
                <input name={`aff_admitad_link_${st.slug}`} defaultValue={aff.cfg.admitad.links[st.slug] ?? ""} placeholder="https://ad.admitad.com/g/XXXX/" />
              </label>
            ))}
            <p className="ad-hint ad-wide">A store set to INRDeals or Admitad with no template gets the plain store link (no commission). Changes reach /go within 5 minutes. Check links in Affiliate Links.</p>
          </div>
        </section>

        <section className="ad-card">
          <div className="ad-ch">
            <div className="ad-tile ad-t-or ad-tile-sm"><PulseIcon size={22} style={{ color: "#fff" }} /></div>
            <h2>Scrape limits</h2>
            <div className="ad-r ad-mut">{stamp("scrape_limits")}</div>
          </div>
          <div className="ad-form">
            <label>Page cap per run <small>listing pages per store × category</small>
              <input name="per_run_max_pages" type="number" min={1} max={200} defaultValue={s.scrapeLimits.per_run_max_pages} required />
            </label>
            {Object.entries(s.scrapeLimits).filter(([k]) => k !== "per_run_max_pages").map(([k, v]) => (
              <label key={k}>{STORE_NAMES[k] ?? k} item cap <small>new products per run</small>
                <input name={`limit_${k}`} type="number" min={0} max={100000} defaultValue={v} />
              </label>
            ))}
          </div>
        </section>

        <div className="ad-savebar">
          <SubmitButton>Save settings</SubmitButton>
          <span className="ad-mut">The scraper reads these values at the start of every run (environment variables are only a fallback).</span>
        </div>
      </form>
    </AdminShell>
  );
}
