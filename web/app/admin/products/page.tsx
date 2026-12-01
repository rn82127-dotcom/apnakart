import { AdminShell } from "@/components/admin/AdminShell";
import { Pager, ProductTable } from "@/components/admin/ProductTable";
import { ProductFilters } from "@/components/admin/ProductFilters";
import { getRefData, listProducts, pendingCount, PER_PAGE, requireAdminPage } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Products" };

type SP = { q?: string; store?: string; cat?: string; status?: string; page?: string; edit?: string; ok?: string; error?: string };

export default async function AdminProductsPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const admin = await requireAdminPage();
  const refs = await getRefData();
  const f = { q: searchParams.q?.trim() || undefined, store: searchParams.store || undefined, cat: searchParams.cat || undefined, status: searchParams.status || undefined };
  const [list, pending] = await Promise.all([listProducts({ ...f, page: Number(searchParams.page) || 1 }, refs), pendingCount()]);
  const qs = new URLSearchParams(Object.entries({ ...f, page: searchParams.page, edit: searchParams.edit }).filter(([, v]) => v) as [string, string][]).toString();
  const back = "/admin/products" + (qs ? `?${qs}` : "");

  return (
    <AdminShell
      active="products" email={admin.email} pending={pending} mock={refs.mock}
      title="Products"
      subtitle={<>{list.total.toLocaleString("en-IN")} products match · 48 per page · edits refresh the public site automatically</>}
      flash={{ ok: searchParams.ok, error: searchParams.error ?? list.error ?? undefined }}
    >
      <ProductFilters action="/admin/products" {...f} stores={refs.stores} categories={refs.categories} />
      <ProductTable rows={list.rows} categories={refs.categories} back={back} editId={searchParams.edit} empty="No products match these filters." />
      <Pager back={back} page={list.page} pages={list.pages} total={list.total} per={PER_PAGE} />
    </AdminShell>
  );
}
