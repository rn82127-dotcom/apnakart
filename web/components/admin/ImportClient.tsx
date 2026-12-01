"use client";
import { useMemo, useState, useTransition } from "react";
import { checkRows, IMPORT_MAX_PRICE, IMPORT_MAX_ROWS, parseCsv, type CheckedRow } from "@/lib/csv";
import type { DeletePreview, ImportResult } from "@/app/admin/import/actions";
import { DownloadIcon, TrashIcon, UploadIcon } from "@/components/icons";

type Props = {
  stores: string[];
  categories: string[];
  defaultApprove: boolean;
  importCsv: (csv: string, approve: boolean) => Promise<ImportResult>;
  previewDelete: (csv: string) => Promise<DeletePreview>;
  confirmDelete: (csv: string) => Promise<DeletePreview>;
};

const readFile = (f: File) => f.text();

export function ImportClient(p: Props) {
  return (
    <div className="ad-grid2 ad-imp">
      <ImportCard {...p} />
      <DeleteCard {...p} />
    </div>
  );
}

function ImportCard({ stores, categories, defaultApprove, importCsv }: Props) {
  const [csv, setCsv] = useState("");
  const [name, setName] = useState("");
  const [approve, setApprove] = useState(defaultApprove);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();
  const [showAll, setShowAll] = useState(false);

  const checked = useMemo(() => (csv ? checkRows(parseCsv(csv), { stores, categories }) : null), [csv, stores, categories]);
  const ok = checked?.rows.filter((r) => !r.errors.length).length ?? 0;
  const bad = (checked?.rows.length ?? 0) - ok;
  const tooMany = (checked?.rows.length ?? 0) > IMPORT_MAX_ROWS;
  const shown: CheckedRow[] = checked ? (showAll ? checked.rows : [...checked.rows.filter((r) => r.errors.length), ...checked.rows.filter((r) => !r.errors.length)].slice(0, 50)) : [];

  return (
    <section className="ad-card">
      <div className="ad-ch">
        <h2>Bulk import</h2>
        <div className="ad-r"><a className="ad-lnk" href="/admin/import/template" download><DownloadIcon size={16} />&nbsp;Template CSV</a></div>
      </div>
      <p className="ad-help">
        Columns: <code>title, brand, category_slug, store, store_product_id, url, price, mrp, image_url, in_stock</code>.
        Price must be ₹{IMPORT_MAX_PRICE} or less; store and category must exist. Rows are matched by store + store_product_id:
        existing products are updated, new ones are created. Up to {IMPORT_MAX_ROWS.toLocaleString("en-IN")} rows per file.
      </p>
      <label className="ad-drop ad-dropz">
        <UploadIcon size={26} />
        <span>{name ? <b>{name}</b> : <>Drop a CSV here or <u>choose a file</u></>}</span>
        <input
          type="file" accept=".csv,text/csv"
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setName(f.name); setResult(null); setCsv(await readFile(f)); } }}
        />
      </label>

      {checked && checked.missing.length > 0 && <p className="ad-err">Missing columns: {checked.missing.join(", ")}. Download the template for the expected header.</p>}
      {checked && !checked.missing.length && (
        <>
          <div className="ad-sum">
            <span className="ad-pill ad-p-g">{ok.toLocaleString("en-IN")} valid</span>
            {bad > 0 && <span className="ad-pill ad-p-r">{bad.toLocaleString("en-IN")} with errors (skipped)</span>}
            {tooMany && <span className="ad-pill ad-p-r">Over the {IMPORT_MAX_ROWS} row limit</span>}
          </div>
          <div className="ad-tscroll ad-prev">
            <table className="ad-q ad-mini-t">
              <thead><tr><th>Line</th><th>Title</th><th>Store</th><th>Category</th><th>Price</th><th>MRP</th><th>Stock</th><th>Check</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.line} className={r.errors.length ? "ad-bad" : ""}>
                    <td>{r.line}</td>
                    <td className="ad-clamp1" title={r.raw.title}>{r.raw.title || "–"}</td>
                    <td>{r.raw.store}<br /><small className="ad-mut">{r.raw.store_product_id}</small></td>
                    <td>{r.raw.category_slug}</td>
                    <td>{r.raw.price}</td>
                    <td>{r.raw.mrp}</td>
                    <td>{r.raw.in_stock || "true"}</td>
                    <td>{r.errors.length ? <span className="ad-errtxt">{r.errors.join("; ")}</span> : <span className="ad-oktxt">OK</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {checked.rows.length > 50 && (
            <button type="button" className="ad-sbtn" onClick={() => setShowAll((v) => !v)}>{showAll ? "Show first 50" : `Show all ${checked.rows.length.toLocaleString("en-IN")} rows`}</button>
          )}
          <div className="ad-row-btns" style={{ marginTop: 14 }}>
            <label className="ad-chk"><input type="checkbox" checked={approve} onChange={(e) => setApprove(e.target.checked)} />Publish new products immediately (approved)</label>
            <button
              type="button" className="ad-cta" disabled={!ok || tooMany || pending}
              onClick={() => start(async () => setResult(await importCsv(csv, approve)))}
            >
              {pending ? "Importing…" : `Import ${ok.toLocaleString("en-IN")} rows`}
            </button>
          </div>
        </>
      )}
      {result && (
        <div className={result.ok ? "ad-okbar" : "ad-err"} role="status" style={{ marginTop: 12 }}>
          {result.message}
          {result.errors && result.errors.length > 0 && <ul className="ad-errlist">{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        </div>
      )}
    </section>
  );
}

function DeleteCard({ previewDelete, confirmDelete }: Props) {
  const [text, setText] = useState("");
  const [prev, setPrev] = useState<DeletePreview | null>(null);
  const [done, setDone] = useState<DeletePreview | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="ad-card">
      <div className="ad-ch"><h2>Bulk delete</h2></div>
      <p className="ad-help">
        Upload a CSV with a <code>store_product_id</code> column (optionally <code>store</code>) or a <code>slug</code> column, or paste one value per line.
        A slug deletes the whole product. A store product id deletes that store&apos;s offer, and the product too when it was its last offer.
      </p>
      <label className="ad-drop ad-dropz ad-dropsm">
        <UploadIcon size={22} />
        <span>Choose a CSV file</span>
        <input type="file" accept=".csv,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setText(await readFile(f)); setPrev(null); setDone(null); } }} />
      </label>
      <textarea
        className="ad-ta" rows={6} value={text} placeholder={"store_product_id\nTSHG7Y8ZK2XQH9\nSDL1234567890"}
        onChange={(e) => { setText(e.target.value); setPrev(null); setDone(null); }} aria-label="Values to delete"
      />
      <div className="ad-row-btns">
        <button type="button" className="ad-sbtn" disabled={!text.trim() || pending} onClick={() => start(async () => { setDone(null); setPrev(await previewDelete(text)); })}>
          {pending && !prev ? "Checking…" : "Preview matches"}
        </button>
        {prev?.ok && (prev.matches?.length ?? 0) > 0 && (
          <button
            type="button" className="ad-cta ad-cta-red" disabled={pending}
            onClick={() => {
              if (!window.confirm(`Delete ${prev.products} products and ${prev.offers} store offers? This cannot be undone.`)) return;
              start(async () => { setDone(await confirmDelete(text)); setPrev(null); });
            }}
          >
            <TrashIcon size={16} />{pending ? "Deleting…" : `Delete ${prev.products} products${prev.offers ? ` + ${prev.offers} offers` : ""}`}
          </button>
        )}
      </div>
      {prev && (
        <div style={{ marginTop: 12 }}>
          <p className={prev.ok ? "ad-help" : "ad-err"}>{prev.message}{prev.unmatched?.length ? ` Not found: ${prev.unmatched.slice(0, 8).join(", ")}${prev.unmatched.length > 8 ? "…" : ""}` : ""}</p>
          {!!prev.matches?.length && (
            <div className="ad-tscroll ad-prev">
              <table className="ad-q ad-mini-t">
                <thead><tr><th>Product</th><th>Store</th><th>Effect</th></tr></thead>
                <tbody>
                  {prev.matches.map((m, i) => (
                    <tr key={i}><td className="ad-clamp1" title={m.title}>{m.title}</td><td>{m.store ?? "all"}</td><td>{m.deletesProduct ? <span className="ad-errtxt">Product deleted</span> : "Offer removed"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {done && <p className={done.ok ? "ad-okbar" : "ad-err"} role="status" style={{ marginTop: 12 }}>{done.message}</p>}
    </section>
  );
}
