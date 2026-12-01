import { AdminShell } from "@/components/admin/AdminShell";
import { SubmitButton } from "@/components/admin/AdminClient";
import { ClockIcon, PulseIcon, ShieldCheckIcon } from "@/components/icons";
import { saveSettings } from "./actions";
import { categoryTree, getRefData, getSettings, pendingCount, requireAdminPage } from "@/lib/admin";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const STORE_NAMES: Record<string, string> = { flipkart: "Flipkart", shopsy: "Shopsy", jiomart: "JioMart", snapdeal: "Snapdeal" };

export default async function AdminSettingsPage(props: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const [s, refs, pending] = await Promise.all([getSettings(), getRefData(), pendingCount()]);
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
              <span><b>Publish new scraped products without review</b><small>Off: new products wait in the approval queue.</small></span>
            </label>
            <label>Minimum rating to auto-approve <small>(empty = any)</small>
              <input name="min_rating" type="number" min={0} max={5} step={0.1} defaultValue={s.autoApprove.minRating ?? ""} />
            </label>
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
              <label key={k}>{STORE_NAMES[k] ?? k} item cap <small>per run</small>
                <input name={`limit_${k}`} type="number" min={0} max={100000} defaultValue={v} />
              </label>
            ))}
          </div>
        </section>

        <div className="ad-savebar">
          <SubmitButton>Save settings</SubmitButton>
          <span className="ad-mut">Note: the scraper still reads SCRAPE_MAX_PAGES and AUTO_APPROVE from its environment until it is wired to these values.</span>
        </div>
      </form>
    </AdminShell>
  );
}
