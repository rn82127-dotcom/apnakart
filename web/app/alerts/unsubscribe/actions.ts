"use server";
import { redirect } from "next/navigation";
import { unsubscribeAlertEmail } from "@/lib/alerts";

export async function unsubscribe(fd: FormData) {
  const t = String(fd.get("t") ?? "");
  const r = await unsubscribeAlertEmail(t);
  redirect(`/alerts/unsubscribe?t=${encodeURIComponent(t)}&done=${r.ok ? "1" : "0"}`);
}
