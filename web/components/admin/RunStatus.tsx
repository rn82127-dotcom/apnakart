const CLS: Record<string, string> = { ok: "ad-p-g", running: "ad-p-b", partial: "ad-p-a", failed: "ad-p-r" };
export function RunStatus({ status }: { status: string }) {
  return <span className={`ad-pill ${CLS[status] ?? "ad-p-a"}`}>{status === "running" && <i className="ad-live" />}{status.toUpperCase()}</span>;
}
