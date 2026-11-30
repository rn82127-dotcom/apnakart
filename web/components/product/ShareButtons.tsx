"use client";
import { LinkIcon } from "../icons";
import { toast } from "../Toast";

export function ShareButtons({ url, text }: { url: string; text: string }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  const open = (href: string) => window.open(href, "_blank", "noopener,noreferrer");
  return (
    <div className="pd-card pd-share" id="share">
      <b>Share</b>
      <button onClick={() => open(`https://wa.me/?text=${t}%20${u}`)}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2a10 10 0 00-8.6 15L2 22l5.1-1.3A10 10 0 1012 2z" /><path fill="#fff" d="M9 7.5c.2 0 .5 0 .6.4l.8 1.9c.1.3 0 .5-.1.6l-.6.7c.6 1.2 1.6 2.2 2.8 2.8l.7-.6c.2-.2.4-.2.6-.1l1.9.8c.3.1.4.4.4.6 0 1-.8 2-1.9 2-3.5 0-7-3.5-7-7 0-1.1.9-2 1.8-2.1z" /></svg>
        WhatsApp
      </button>
      <button onClick={() => open(`https://www.facebook.com/sharer/sharer.php?u=${u}`)}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1877F2" /><path fill="#fff" d="M13.4 22v-7h2.3l.4-2.8h-2.7v-1.8c0-.8.2-1.3 1.4-1.3h1.4V6.6c-.3 0-1.1-.1-2.1-.1-2 0-3.4 1.2-3.4 3.5v2.2H8.5V15h2.3v7z" /></svg>
        Facebook
      </button>
      <button onClick={() => open(`https://t.me/share/url?url=${u}&text=${t}`)}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#229ED9" /><path fill="#fff" d="M6 11.7l10.6-4.1c.5-.2.9.1.8.8l-1.8 8.5c-.1.6-.5.7-1 .5l-2.7-2-1.3 1.3c-.2.2-.3.3-.6.3l.2-2.8 5-4.6c.2-.2 0-.3-.3-.1l-6.2 3.9-2.7-.8c-.6-.2-.6-.6.1-.9z" /></svg>
        Telegram
      </button>
      <button
        onClick={() => {
          navigator.clipboard?.writeText(url).catch(() => {});
          toast("Link copied");
        }}
      >
        <LinkIcon style={{ color: "#5B2EE6" }} />
        <span>Copy link</span>
      </button>
    </div>
  );
}
