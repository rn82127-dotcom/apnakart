import "server-only";
/**
 * Minimal email sender for alerts. Provider is picked by env:
 *   EMAIL_PROVIDER=brevo|resend (optional; otherwise whichever key is set), BREVO_API_KEY or RESEND_API_KEY,
 *   EMAIL_FROM="ApnaKart <alerts@example.com>" (must be a verified sender/domain at the provider).
 * Same file lives in scraper/src/lib/email.ts; keep them in sync.
 */
export interface MailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl?: string;
}
export interface MailResult { ok: boolean; provider: string; id?: string; error?: string }

export function emailProvider(): "brevo" | "resend" | null {
  const p = (process.env.EMAIL_PROVIDER || "").toLowerCase();
  if (p === "brevo" && process.env.BREVO_API_KEY) return "brevo";
  if (p === "resend" && process.env.RESEND_API_KEY) return "resend";
  if (process.env.BREVO_API_KEY) return "brevo";
  if (process.env.RESEND_API_KEY) return "resend";
  return null;
}

function parseFrom(from: string): { name: string; email: string } {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || "ApnaKart", email: m[2] } : { name: "ApnaKart", email: from.trim() };
}

export async function sendMail(m: MailInput): Promise<MailResult> {
  const provider = emailProvider();
  const from = process.env.EMAIL_FROM || "";
  if (!provider) return { ok: false, provider: "none", error: "No email provider key set (BREVO_API_KEY or RESEND_API_KEY)" };
  if (!from) return { ok: false, provider, error: "EMAIL_FROM is not set" };
  const headers: Record<string, string> = {};
  if (m.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${m.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  try {
    let res: Response;
    if (provider === "brevo") {
      res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ sender: parseFrom(from), to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text, headers }),
        signal: AbortSignal.timeout(15000),
      });
    } else {
      res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text, headers }),
        signal: AbortSignal.timeout(15000),
      });
    }
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return { ok: false, provider, error: `${res.status} ${String(body.message ?? body.name ?? "").slice(0, 300)}` };
    return { ok: true, provider, id: String(body.messageId ?? body.id ?? "") };
  } catch (e) {
    return { ok: false, provider, error: (e as Error).message.slice(0, 300) };
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

function layout(title: string, body: string, unsubscribeUrl?: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f5fb;font-family:Arial,Helvetica,sans-serif;color:#1b1f3b">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:#1e1b6b;color:#fff;padding:16px 22px;font-size:20px;font-weight:bold">Apna<span style="color:#ff9f1c">Kart</span></td></tr>
<tr><td style="padding:22px"><h1 style="font-size:19px;margin:0 0 12px">${esc(title)}</h1>${body}</td></tr>
<tr><td style="padding:14px 22px;background:#f8f8fc;font-size:12px;color:#6b6f8a">Prices can change on the store at any time. Check the final price before you buy.${
    unsubscribeUrl ? `<br><a href="${esc(unsubscribeUrl)}" style="color:#6b6f8a">Unsubscribe from ApnaKart alerts</a>` : ""
  }</td></tr></table></td></tr></table></body></html>`;
}
const button = (href: string, label: string) =>
  `<p style="margin:18px 0"><a href="${esc(href)}" style="background:#ff9f1c;color:#1b1f3b;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px;display:inline-block">${esc(label)}</a></p>`;

export function confirmEmail(site: string, token: string, productTitle: string | null, target: number | null) {
  const url = `${site}/alerts/confirm?t=${token}`;
  const what = productTitle ? `${productTitle}${target ? ` at ${inr(target)} or less` : ""}` : "your price alert";
  return {
    subject: "Confirm your ApnaKart price alert",
    html: layout("Confirm your email", `<p>Tap the button to confirm your email and start your alert for <b>${esc(what)}</b>.</p>${button(url, "Confirm my alert")}<p style="font-size:13px;color:#6b6f8a">Didn't ask for this? Ignore this email and nothing will be sent.</p>`),
    text: `Confirm your email to start your ApnaKart alert for ${what}: ${url}\n\nDidn't ask for this? Ignore this email.`,
  };
}

export function alertEmail(
  site: string,
  kind: "price" | "back_in_stock",
  p: { title: string; slug: string; price: number; target: number; image?: string | null },
  unsubscribeUrl: string,
) {
  const url = `${site}/product/${p.slug}`;
  const title = kind === "price" ? `Price dropped to ${inr(p.price)}` : "Back in stock";
  const line = kind === "price" ? `Your target was ${inr(p.target)}. It's now <b>${inr(p.price)}</b>.` : `It's available again at <b>${inr(p.price)}</b>.`;
  const img = p.image ? `<p><img src="${esc(p.image)}" alt="" width="140" style="border-radius:10px;max-width:140px"></p>` : "";
  return {
    subject: kind === "price" ? `Price drop: ${p.title.slice(0, 60)} now ${inr(p.price)}` : `Back in stock: ${p.title.slice(0, 70)}`,
    html: layout(title, `${img}<p style="font-weight:bold">${esc(p.title)}</p><p>${line}</p>${button(url, "See the deal")}${kind === "price" ? `<p style="font-size:13px;color:#6b6f8a">This price alert has now been used. Set a new one on the product page any time.</p>` : ""}`, unsubscribeUrl),
    text: `${title}\n${p.title}\n${kind === "price" ? `Target ${inr(p.target)}, now ${inr(p.price)}` : `Now ${inr(p.price)}`}\n${url}\n\nUnsubscribe: ${unsubscribeUrl}`,
  };
}
