import { AdminShell } from "@/components/admin/AdminShell";
import { ImportClient } from "@/components/admin/ImportClient";
import { confirmDelete, importCsv, previewDelete } from "./actions";
import { getRefData, pendingCount, requireAdminPage } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "CSV import" };

export default async function AdminImportPage() {
  const admin = await requireAdminPage();
  const [refs, pending] = await Promise.all([getRefData(), pendingCount()]);
  return (
    <AdminShell
      active="import" email={admin.email} pending={pending} mock={refs.mock}
      title="CSV Import & Delete"
      subtitle="Add or update products in bulk, or remove them by store product id or slug. Everything is validated before it is written."
    >
      <ImportClient
        stores={refs.stores.map((s) => s.slug)}
        categories={refs.categories.map((c) => c.slug)}
        defaultApprove
        importCsv={importCsv}
        previewDelete={previewDelete}
        confirmDelete={confirmDelete}
      />
      <section className="ad-card" style={{ marginTop: 16 }}>
        <div className="ad-ch"><h2>Category slugs <small>({refs.categories.length})</small></h2></div>
        <p className="ad-help">Use a leaf slug where possible so products land in the right sub-category.</p>
        <div className="ad-slugs">
          {refs.categories.filter((c) => c.parentId == null).map((r) => (
            <div key={r.id}>
              <b>{r.slug}</b>
              <span>{refs.categories.filter((c) => c.parentId === r.id).map((c) => c.slug).join(", ")}</span>
            </div>
          ))}
        </div>
      </section>
    </AdminShell>
  );
}
