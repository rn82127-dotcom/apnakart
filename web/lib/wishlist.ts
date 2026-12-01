/** Wishlist is local-only (no login): product ids in localStorage. TODO: sync to a `wishlists` table once user accounts exist. */
export const WISHLIST_KEY = "ak_wishlist";
export const WISHLIST_EVENT = "ak-wishlist";

export function readWishlist(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeWishlist(ids: string[]) {
  localStorage.setItem(WISHLIST_KEY, JSON.stringify([...new Set(ids)]));
  window.dispatchEvent(new Event(WISHLIST_EVENT));
}

/** Subscribes to changes from this tab and other tabs. */
export function onWishlistChange(fn: () => void) {
  const onStorage = (e: StorageEvent) => e.key === WISHLIST_KEY && fn();
  window.addEventListener(WISHLIST_EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(WISHLIST_EVENT, fn);
    window.removeEventListener("storage", onStorage);
  };
}
