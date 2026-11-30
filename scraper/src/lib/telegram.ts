import { config } from "../config.js";

/** Send a message to the admin Telegram chat. No-op when env is missing. */
export async function telegram(text: string) {
  if (!config.telegramToken || !config.telegramChatId) {
    console.log("[telegram] (not configured)", text);
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${config.telegramToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: config.telegramChatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    if (!res.ok) console.error("[telegram] HTTP", res.status, await res.text());
  } catch (e) {
    console.error("[telegram] failed", e);
  }
}
