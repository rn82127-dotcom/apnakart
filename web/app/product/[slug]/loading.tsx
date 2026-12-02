import { SiteShell } from "@/components/SiteShell";

/** Shown at once while a product page renders (first open of a product that is not cached yet). */
export default function Loading() {
  return (
    <SiteShell>
    <div className="wrap" style={{ padding: "24px 16px" }} aria-busy="true" aria-label="Loading product">
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <div className="skel" style={{ height: 340, borderRadius: 16, background: "#eef0f4" }} />
        <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ height: 24, width: "80%", borderRadius: 8, background: "#eef0f4" }} />
          <div style={{ height: 18, width: "50%", borderRadius: 8, background: "#eef0f4" }} />
          <div style={{ height: 40, width: "40%", borderRadius: 8, background: "#eef0f4" }} />
          <div style={{ height: 120, borderRadius: 12, background: "#eef0f4" }} />
        </div>
      </div>
    </div>
    </SiteShell>
  );
}
