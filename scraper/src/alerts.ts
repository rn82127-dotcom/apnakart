/**
 * Alert worker (GitHub Actions, every 30 min).
 * 1. alerts_queue_due() queues price / back-in-stock emails for confirmed, subscribed emails
 *    (current fresh in-stock price from product_cards_mv; unique per alert + kind, so no duplicate sends).
 * 2. Sends every pending delivery (and retries failed ones, up to 4 attempts with backoff), confirm emails included.
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_URL, BREVO_API_KEY or RESEND_API_KEY, EMAIL_FROM. DRY_RUN=1 = no sends.
 * Without an email key it only queues and exits (deliveries stay pending until a key exists).
 */
import { db } from "./lib/db.js";
import { alertEmail, confirmEmail, emailProvider, sendMail } from "./lib/email.js";

const SITE = (process.env.SITE_URL || "https://apanakart.vercel.app").replace(/\/$/, "");
const DRY = process.env.DRY_RUN === "1";
const MAX_ATTEMPTS = 4;
const BATCH = 200;

type Row = Record<string, any>;

async function main() {
  const sb = db();
  const { data: queued, error: qe } = await sb.rpc("alerts_queue_due");
  if (qe) throw qe;
  console.log("[alerts] queued", queued);

  if (!emailProvider()) {
    console.log("[alerts] no BREVO_API_KEY / RESEND_API_KEY set; deliveries stay pending");
    return;
  }

  const { data: due, error } = await sb
    .from("alert_deliveries")
    .select("id, alert_id, email, kind, attempts, price")
    .neq("status", "sent")
    .lt("attempts", MAX_ATTEMPTS)
    .lte("next_attempt_at", new Date().toISOString())
    .order("id")
    .limit(BATCH);
  if (error) throw error;
  if (!due?.length) return console.log("[alerts] nothing to send");

  const emails = [...new Set(due.map((d) => d.email))];
  const alertIds = [...new Set(due.map((d) => d.alert_id).filter(Boolean))];
  const [{ data: subs }, { data: alerts }] = await Promise.all([
    sb.from("alert_emails").select("email, confirm_token, unsubscribe_token, confirmed_at, unsubscribed_at").in("email", emails),
    alertIds.length
      ? sb.from("alerts").select("id, product_id, target_price, products(title, slug, image_url)").in("id", alertIds)
      : Promise.resolve({ data: [] as Row[] }),
  ]);
  const subBy = new Map((subs ?? []).map((s: Row) => [s.email, s]));
  const alertBy = new Map((alerts ?? []).map((a: Row) => [a.id, a]));
  // Latest unconfirmed alert per email, so the confirm email can name the product.
  const pendingAlerts = new Map<string, Row>();
  const unconfirmed = emails.filter((e) => !subBy.get(e)?.confirmed_at);
  if (unconfirmed.length) {
    const { data } = await sb.from("alerts").select("email, target_price, products(title)").in("email", unconfirmed).order("created_at", { ascending: false });
    for (const a of data ?? []) if (!pendingAlerts.has(a.email)) pendingAlerts.set(a.email, a);
  }

  let sent = 0, failed = 0, skipped = 0;
  for (const d of due as Row[]) {
    const sub = subBy.get(d.email);
    const unsub = sub ? `${SITE}/api/alerts/unsubscribe?t=${sub.unsubscribe_token}` : undefined;
    let mail: { subject: string; html: string; text: string } | null = null;

    if (!sub || sub.unsubscribed_at) mail = null;
    else if (d.kind === "confirm") {
      if (sub.confirmed_at) mail = null; // already confirmed: no need to send
      else {
        const a = pendingAlerts.get(d.email);
        mail = confirmEmail(SITE, sub.confirm_token, a?.products?.title ?? null, a ? Number(a.target_price) : null);
      }
    } else {
      const a = alertBy.get(d.alert_id);
      if (a?.products && sub.confirmed_at)
        mail = alertEmail(SITE, d.kind, { title: a.products.title, slug: a.products.slug, image: a.products.image_url, price: Number(d.price), target: Number(a.target_price) }, unsub!);
    }

    if (!mail) {
      // Nothing to send any more (unsubscribed, confirmed already, product removed): close it without sending.
      await sb.from("alert_deliveries").update({ status: "failed", attempts: MAX_ATTEMPTS, last_error: "skipped: no longer applicable" }).eq("id", d.id);
      skipped++;
      continue;
    }
    if (DRY) { console.log("[alerts] DRY_RUN would send", d.kind, "to", d.email.replace(/(.).*@/, "$1***@")); continue; }

    const r = await sendMail({ to: d.email, ...mail, unsubscribeUrl: d.kind === "confirm" ? undefined : unsub });
    const attempts = Number(d.attempts) + 1;
    if (r.ok) {
      sent++;
      await sb.from("alert_deliveries").update({ status: "sent", attempts, provider: r.provider, provider_id: r.id ?? null, sent_at: new Date().toISOString(), last_error: null }).eq("id", d.id);
      if (d.kind === "confirm") await sb.from("alert_emails").update({ confirm_sent_at: new Date().toISOString() }).eq("email", d.email);
    } else {
      failed++;
      const next = new Date(Date.now() + attempts * 30 * 60 * 1000).toISOString();
      await sb.from("alert_deliveries").update({ status: "failed", attempts, provider: r.provider, last_error: r.error ?? "unknown", next_attempt_at: next }).eq("id", d.id);
      console.error("[alerts] send failed", d.id, r.error);
    }
  }
  console.log(`[alerts] sent ${sent}, failed ${failed}, skipped ${skipped}`);
}

main().catch((e) => {
  console.error("[alerts] fatal", e);
  process.exit(1);
});
