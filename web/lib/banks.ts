/** Bank logos (Wikimedia Commons / Wikipedia) in public/img/banks, matched by bank name or offer text. */
const BANKS: { re: RegExp; name: string; logo?: string; color: string }[] = [
  { re: /\bhdfc\b/i, name: "HDFC Bank", logo: "hdfc", color: "#004C8F" },
  { re: /\bsbi\b|state bank/i, name: "SBI Card", logo: "sbi", color: "#1E6DD8" },
  { re: /\bicici\b/i, name: "ICICI Bank", logo: "icici", color: "#AE282E" },
  { re: /\baxis\b/i, name: "Axis Bank", logo: "axis", color: "#97144D" },
  { re: /\bkotak\b/i, name: "Kotak Bank", logo: "kotak", color: "#ED1C24" },
  { re: /\bbob\b|baroda/i, name: "Bank of Baroda", logo: "bob", color: "#F15A29" },
  { re: /\bidfc\b/i, name: "IDFC FIRST Bank", logo: "idfc", color: "#9C1D26" },
  { re: /\bau\b(?: small| bank| credit|$)|au small finance/i, name: "AU Bank", logo: "au", color: "#6D2077" },
  { re: /\bfederal\b/i, name: "Federal Bank", logo: "federal", color: "#1B4F9C" },
  { re: /\brbl\b/i, name: "RBL Bank", logo: "rbl", color: "#21409A" },
  { re: /\byes bank\b/i, name: "Yes Bank", logo: "yes", color: "#0B3E8E" },
  { re: /\bindusind\b/i, name: "IndusInd Bank", logo: "indusind", color: "#98272A" },
  { re: /\bhsbc\b/i, name: "HSBC", logo: "hsbc", color: "#DB0011" },
  { re: /\bamex\b|american express/i, name: "American Express", logo: "amex", color: "#2E77BC" },
  { re: /\bciti(bank)?\b/i, name: "Citi", logo: "citi", color: "#056DAE" },
  { re: /\bpaytm\b/i, name: "Paytm", logo: "paytm", color: "#00BAF2" },
  { re: /\bone ?card\b/i, name: "OneCard", color: "#111111" },
];

export interface BankInfo {
  name: string;
  logo: string | null;
  color: string;
  initial: string;
}

/** Finds the bank in a coupon's bank field (preferred) or its title. Null when no bank is named. */
export function bankInfo(bank?: string | null, title?: string | null): BankInfo | null {
  const head = bank ? bank.split("·")[0].trim() : "";
  for (const src of [head, title ?? ""]) {
    if (!src) continue;
    const b = BANKS.find((x) => x.re.test(src));
    if (b) return { name: b.name, logo: b.logo ? `/img/banks/${b.logo}.webp` : null, color: b.color, initial: b.name[0] };
  }
  if (head) return { name: head, logo: null, color: "#1F4FE0", initial: head[0]?.toUpperCase() ?? "B" };
  return null;
}
