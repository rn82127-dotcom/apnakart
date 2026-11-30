export function slugify(title: string, suffix: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 70)
    .replace(/-+$/, "");
  return `${base}-${suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-6)}`;
}
