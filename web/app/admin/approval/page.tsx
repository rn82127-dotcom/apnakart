import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { Pager, ProductTable } from "@/components/admin/ProductTable";
import { ProductFilters } from "@/components/admin/ProductFilters";
import { getRefData, getSettings, listProducts, PER_PAGE, requireAdminPage } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Approval queue" };

type SP = { q?: string; store?: string; cat?: string; page?: string; edit?: string; ok?: string; error?: string };

export default async function AdminApprovalPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const [refs, settings] = await Promise.all([getRefData(), getSettings()]);
  const f = { q: searchParams.q?.trim() || undefined, store: searchParams.store || undefined, cat: searchParams.cat || undefined };
  const list = await listProducts({ ...f, status: "pending", page: Number(searchParams.page) || 1 }, refs);
  const qs = new URLSearchParams(Object.entries({ ...f, page: searchParams.page, edit: searchParams.edit }).filter(([, v]) => v) as [string, string][]).toString();
  const back = "/admin/approval" + (qs ? `?${qs}` : "");
  const filtered = !!(f.q || f.store || f.cat);

  return (
    <AdminShell
      active="approval" email={admin.email} pending={filtered ? undefined : list.total} mock={refs.mock}
      title="Approval Queue"
      subtitle={<>{list.total.toLocaleString("en-IN")} pending · new scraped products wait here until approved · auto-approve is <b>{settings.autoApprove.enabled ? "on" : "off"}</b> (<Link className="ad-tlink" href="/admin/settings">change</Link>)</>}
      flash={{ ok: searchParams.ok, error: searchParams.error ?? list.error ?? undefined }}
    >
      <ProductFilters action="/admin/approval" {...f} stores={refs.stores} categories={refs.categories} showStatus={false} />
      <ProductTable
        rows={list.rows} categories={refs.categories} back={back} editId={searchParams.edit}
        empty={filtered ? "No pending products match these filters." : "The queue is empty. Every product is reviewed."}
      />
      <Pager back={back} page={list.page} pages={list.pages} total={list.total} per={PER_PAGE} />
    </AdminShell>
  );
}
