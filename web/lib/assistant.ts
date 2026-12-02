/**
 * AI shopping assistant.
 * 1. Reads the question (English or Hinglish): budget, category, sort wish, extra keywords.
 * 2. Finds real products with queryProducts (same data as the site).
 * 3. Writes the reply: with an AI key (AI_API_KEY, any OpenAI-compatible API) the model writes it
 *    from the products found; without a key a built-in reply is used. Either way it only
 *    recommends products that exist on ApnaKart.
 */
import "server-only";
import { getCategories, queryProducts } from "./data";
import { inr, pctOff } from "./format";
import { MAX_PRICE } from "./site";
import { STORES } from "./stores";
import type { SortKey } from "./listing";
import type { Category, ProductCard } from "./types";

export interface AssistantContext {
  cats: string[];
  keywords: string[];
  max: number;
  min: number;
  sort: SortKey;
}

export interface AssistantReply {
  answer: string;
  products: ProductCard[];
  context: AssistantContext;
  /** Link to the full listing for this question. */
  more: string;
  ai: boolean;
}

/** Words that point at a category slug (roots and sub-categories). */
const SYNONYMS: [RegExp, string[]][] = [
  [/\b(earbuds?|tws|airdopes?|buds|in-?ear)\b/, ["true-wireless-earbuds", "earbuds"]],
  [/\b(neckband|neck band)\b/, ["neckband-earphones", "earbuds"]],
  [/\b(earphones?|headphones?|headset|wired)\b/, ["earbuds"]],
  [/\b(speakers?)\b/, ["bluetooth-speakers", "earbuds"]],
  [/\b(chargers?|cables?|charging|usb|type-?c)\b/, ["chargers-cables", "earbuds"]],
  [/\b(earrings?|jhumk[ai]s?|jhumkas?|studs?|bali|hoops?|danglers?)\b/, ["earrings", "jewellery"]],
  [/\b(necklaces?|chains?|pendants?|mangalsutra)\b/, ["necklaces", "jewellery"]],
  [/\b(bangles?|bracelets?|kada|chudi(yan)?)\b/, ["bangles-bracelets", "jewellery"]],
  [/\b(rings?|anguthi)\b/, ["rings", "jewellery"]],
  [/\b(anklets?|payal)\b/, ["anklets", "jewellery"]],
  [/\b(jewel(le)?ry|jewelry|gehne?)\b/, ["jewellery"]],
  [/\b(t-?shirts?|tees?)\b/, ["men-tshirts", "fashion"]],
  [/(?<!t-)\bshirts?\b/, ["men-shirts", "fashion"]],
  [/\b(kurt[ia]s?|kurtis)\b/, ["women-kurtis", "fashion"]],
  [/\b(tops|crop tops?|women tops?|ladies tops?)\b/, ["women-tops", "fashion"]],
  [/\b(sarees?|saris?)\b/, ["sarees", "fashion"]],
  [/\b(leggings?)\b/, ["leggings", "fashion"]],
  [/\b(kids? wear|baby clothes)\b/, ["kids-wear", "fashion"]],
  [/\b(clothes|kapde|fashion|dress(es)?)\b/, ["fashion"]],
  [/\b(kitchen|peeler|grater|chopper|knife|whisk)\b/, ["kitchen-tools", "kitchen"]],
  [/\b(containers?|storage|dabba)\b/, ["storage-containers", "kitchen"]],
  [/\b(bottles?|flask|sipper)\b/, ["water-bottles", "kitchen"]],
  [/\b(lunch ?box(es)?|tiffin)\b/, ["lunch-boxes", "kitchen"]],
  [/\b(cookware|pans?|kadai|tawa|pots?)\b/, ["cookware", "kitchen"]],
  [/\b(back ?covers?|phone covers?|mobile covers?|cases?|covers?)\b/, ["back-covers", "mobile-covers"]],
  [/\b(screen ?guards?|tempered|protectors?)\b/, ["screen-guards", "mobile-covers"]],
  [/\b(holders?|stands?|tripods?|selfie)\b/, ["mobile-holders", "mobile-covers"]],
  [/\b(lipsticks?|lip)\b/, ["lipstick", "beauty"]],
  [/\b(face ?wash|cleanser)\b/, ["face-wash", "beauty"]],
  [/\b(serums?|skin ?care|moisturi[sz]er|sunscreen|cream)\b/, ["skincare", "beauty"]],
  [/\b(hair|shampoo|hair ?oil|conditioner|comb)\b/, ["hair-care", "beauty"]],
  [/\b(makeup|make-up|kajal|eyeliner)\b/, ["makeup-kits", "beauty"]],
  [/\b(perfumes?|deo(dorant)?s?|attar|fragrance)\b/, ["perfumes", "beauty"]],
  [/\b(beauty|cosmetics?)\b/, ["beauty"]],
  [/\b(teddy|soft toys?|plush)\b/, ["soft-toys", "toys"]],
  [/\b(educational|learning|blocks?)\b/, ["educational-toys", "toys"]],
  [/\b(rc|remote control|remote car)\b/, ["rc-toys", "toys"]],
  [/\b(puzzles?|board games?|ludo|chess)\b/, ["puzzles-games", "toys"]],
  [/\b(toys?|khilone?)\b/, ["toys"]],
  [/\b(wall|stickers?|posters?|paintings?)\b/, ["wall-decor", "home-decor"]],
  [/\b(plants?)\b/, ["artificial-plants", "home-decor"]],
  [/\b(cushions?)\b/, ["cushion-covers", "home-decor"]],
  [/\b(bed ?sheets?|chadar)\b/, ["bedsheets", "home-decor"]],
  [/\b(lights?|fairy|diwali lights|lamps?)\b/, ["decor-lights", "home-decor"]],
  [/\b(home ?decor|decor|decoration)\b/, ["home-decor"]],
  [/\b(sneakers?|sports shoes?|running shoes?)\b/, ["men-sneakers", "footwear"]],
  [/\b(sandals?|heels?)\b/, ["women-sandals", "footwear"]],
  [/\b(slippers?|flip-?flops?|chappal)\b/, ["slippers", "footwear"]],
  [/\b(shoes?|footwear|joote?)\b/, ["footwear"]],
  [/\b(smart ?watch(es)?)\b/, ["smart-watches", "smartwatches"]],
  [/\b(fitness bands?|bands?)\b/, ["fitness-bands", "smartwatches"]],
  [/(?<!smart ?)\b(watch(es)?|ghadi)\b/, ["watches"]],
  [/\b(backpacks?|school bags?|college bags?)\b/, ["backpacks", "bags"]],
  [/\b(handbags?|purses?)\b/, ["handbags", "bags"]],
  [/\b(wallets?)\b/, ["wallets", "bags"]],
  [/\b(sling ?bags?)\b/, ["sling-bags", "bags"]],
  [/\b(bags?|thaila)\b/, ["bags"]],
];

const STOP = new Set(
  (
    "a an the i me my we you your for to of in on at with and or is are be it this that some any show find get give suggest recommend " +
    "best good great nice top cheap cheapest cheaper budget low lowest price prices rs inr rupees rupee rupay rupaye under below less than within upto up max " +
    "around about between above over more product products item items buy want need please pls deal deals offer offers discount sale latest new rating rated " +
    "mujhe muje mere mera meri ke ki ka ko se me mein hai hain chahiye chaiye dikhao batao do wala wali wale koi kuch acha achha accha sasta saste sasti " +
    "tak andar niche kam zyada jyada aur bhi ek liye kya kaun sa sabse best-selling"
  ).split(/\s+/),
);

const num = (s: string, k?: string) => {
  const n = Number(s.replace(/,/g, ""));
  return k ? n * 1000 : n;
};

export function parseQuestion(text: string, cats: Category[], prev?: AssistantContext | null): AssistantContext {
  const t = ` ${text.toLowerCase().replace(/₹/g, " rs ").replace(/\s+/g, " ")} `;
  let max = 0;
  let min = 0;

  const between = t.match(/between\s*(?:rs\.?\s*)?(\d[\d,]*)(k)?\s*(?:and|to|-)\s*(?:rs\.?\s*)?(\d[\d,]*)(k)?/);
  if (between) {
    min = num(between[1], between[2]);
    max = num(between[3], between[4]);
  }
  const under =
    t.match(/(?:under|below|less than|within|upto|up to|max(?:imum)?|budget(?: of| is)?|<=?)\s*(?:rs\.?|inr)?\s*(\d[\d,]*)(k)?/) ??
    t.match(/(\d[\d,]*)(k)?\s*(?:rs\.?|rupees?|rupaye?|rupay)?\s*(?:ke andar|ke under|ke niche|tak|se kam|se niche|or less|max)\b/) ??
    t.match(/(?:rs\.?|inr)\s*(\d[\d,]*)(k)?/) ??
    t.match(/(\d[\d,]*)(k)?\s*(?:rs\.?|rupees?|rupaye?|rupay)\b/);
  if (!between && under) max = num(under[1], under[2]);
  const above = t.match(/(?:above|over|more than|from|starting)\s*(?:rs\.?|inr)?\s*(\d[\d,]*)(k)?/) ?? t.match(/(\d[\d,]*)(k)?\s*(?:se upar|se zyada|se jyada)/);
  if (!between && above) min = num(above[1], above[2]);

  const found: string[] = [];
  const slugs = new Set(cats.map((c) => c.slug));
  for (const [re, targets] of SYNONYMS) {
    if (!re.test(t)) continue;
    const hit = targets.find((s) => slugs.has(s));
    if (hit && !found.includes(hit)) found.push(hit);
  }
  // Exact category names too ("Jewellery Sets", "Kids Shoes").
  for (const c of cats) if (t.includes(` ${c.name.toLowerCase()} `) && !found.includes(c.slug)) found.push(c.slug);
  // Prefer the most specific: drop a root when one of its sub-categories matched.
  const specific = found.filter((s) => {
    const c = cats.find((x) => x.slug === s);
    return !(c && c.parentId == null && found.some((o) => cats.find((x) => x.slug === o)?.parentId === c.id));
  });

  let sort: SortKey = "disc";
  if (/\b(cheapest|cheaper|lowest|sasta|saste|sasti|sabse kam)\b/.test(t)) sort = "low";
  else if (/\b(rating|rated|reviews?|popular)\b/.test(t)) sort = "rate";
  else if (/\b(new|latest|naya|nayi)\b/.test(t)) sort = "new";
  else if (/\b(price drop|dropped|drop)\b/.test(t)) sort = "drop";

  const catWords = new Set(
    SYNONYMS.filter(([re]) => re.test(t))
      .flatMap(([re]) => (t.match(new RegExp(re.source, "g")) ?? []).flatMap((m) => m.split(/\s+/))),
  );
  const keywords = t
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !catWords.has(w) && !/^\d/.test(w) && !/^\d+k$/.test(w))
    .slice(0, 3);

  const ctx: AssistantContext = {
    cats: specific,
    keywords,
    max: Math.min(max > 0 ? max : prev?.max ?? MAX_PRICE, MAX_PRICE),
    min: min > 0 ? Math.min(min, MAX_PRICE) : 0,
    sort,
  };
  // Follow-ups ("aur sasta", "under 300") keep the previous category.
  if (prev && !ctx.cats.length && !ctx.keywords.length) {
    ctx.cats = prev.cats;
    ctx.keywords = prev.keywords;
  }
  return ctx;
}

async function search(ctx: AssistantContext, useCats: boolean, useKeywords: boolean, size = 48): Promise<ProductCard[]> {
  const r = await queryProducts({
    max: ctx.max,
    cats: useCats ? ctx.cats : [],
    q: useKeywords ? ctx.keywords.join(" ") : "",
    sort: ctx.sort,
    pageSize: size,
  });
  return r.items.filter((p) => p.price >= ctx.min);
}

function listUrl(ctx: AssistantContext, usedCats: boolean, usedKeywords: boolean): string {
  const sp = new URLSearchParams();
  if (usedKeywords && ctx.keywords.length) sp.set("q", ctx.keywords.join(" "));
  if (usedCats && ctx.cats.length) sp.set("cat", ctx.cats.join(","));
  if (ctx.sort !== "mix") sp.set("sort", ctx.sort);
  if (ctx.max < MAX_PRICE) sp.set("max", String(ctx.max));
  const qs = sp.toString();
  return `/under-999${qs ? `?${qs}` : ""}#listing`;
}

const SORT_WORD: Record<SortKey, string> = {
  mix: "recommended",
  pop: "most popular first",
  low: "lowest price first",
  disc: "biggest discount first",
  drop: "biggest price drop first",
  rate: "best rated first",
  new: "newest first",
};

function builtInAnswer(ctx: AssistantContext, products: ProductCard[], cats: Category[], relaxed: string | null): string {
  if (!products.length)
    return `I couldn't find anything for that under ${inr(ctx.max)}. Try a bigger budget or another category, for example "earbuds under 999".`;
  const what = ctx.cats.length ? ctx.cats.map((s) => cats.find((c) => c.slug === s)?.name ?? s).join(" & ") : "all products";
  const top = products[0];
  const off = pctOff(top.price, top.mrp);
  const lines = [
    `${products.length === 1 ? "Found 1 match in" : `Here are ${products.length} picks from`} ${what.toLowerCase()} under ${inr(ctx.max)}${ctx.min ? ` from ${inr(ctx.min)}` : ""}, ${SORT_WORD[ctx.sort]}.`,
    `Top pick: ${top.title.slice(0, 70)} at ${inr(top.price)} on ${STORES[top.store]?.name ?? top.store}${off ? ` (${off}% off MRP)` : ""}.`,
  ];
  if (relaxed) lines.push(relaxed);
  lines.push("Open any product to compare stores and set a price alert.");
  return lines.join(" ");
}

async function aiAnswer(question: string, ctx: AssistantContext, products: ProductCard[]): Promise<string | null> {
  const key = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
  if (!key || !products.length) return null;
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const list = products.slice(0, 8).map((p, i) => ({
    n: i + 1,
    title: p.title.slice(0, 90),
    price: p.price,
    mrp: p.mrp,
    off: pctOff(p.price, p.mrp),
    store: STORES[p.store]?.name ?? p.store,
    rating: p.ratingCount ? p.rating : null,
    stores: p.storeCount,
  }));
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 220,
        messages: [
          {
            role: "system",
            content:
              "You are ApnaKart's shopping assistant for products under ₹999 on Flipkart, Shopsy, JioMart, Snapdeal and Croma. " +
              "Answer in the user's language (English or Hinglish). In 2-4 short sentences recommend the best 1-3 products ONLY from the JSON list, " +
              "by their number, with price and store, and say why (price, discount, rating). Never invent products, prices, specs or features the list does not show. " +
              "If the user asked for a feature the list cannot confirm (like battery life), say they should check it on the product page. No markdown.",
          },
          { role: "user", content: `Question: ${question}\nBudget: up to ₹${ctx.max}\nProducts: ${JSON.stringify(list)}` },
        ],
      }),
    });
    if (!res.ok) {
      console.error("[assistant] AI", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    const j = await res.json();
    const text = String(j?.choices?.[0]?.message?.content ?? "").trim();
    return text || null;
  } catch (e) {
    console.error("[assistant] AI error", e);
    return null;
  }
}

export async function askAssistant(question: string, prev?: AssistantContext | null): Promise<AssistantReply> {
  const cats = await getCategories();
  const ctx = parseQuestion(question, cats, prev);
  const hasC = ctx.cats.length > 0;
  const hasK = ctx.keywords.length > 0;

  // Widest match first, then relax: keywords are dropped before the category.
  let products: ProductCard[] = [];
  let used = { c: hasC, k: hasK };
  let relaxed: string | null = null;
  const tries: [boolean, boolean, string | null][] = [
    [hasC, hasK, null],
    [hasC, false, hasK ? `Nothing matched "${ctx.keywords.join(" ")}" exactly, so these are the closest in that category.` : null],
    [false, hasK, null],
    [false, false, "I couldn't match the category, so these are the best deals in your budget."],
  ];
  const seen = new Set<string>();
  for (const [c, k, note] of tries) {
    const key = `${c}|${k}`;
    if (seen.has(key) || (c && !hasC) || (k && !hasK)) continue;
    seen.add(key);
    products = await search(ctx, c, k);
    if (products.length >= 3 || (products.length && !k)) {
      used = { c, k };
      relaxed = (hasC && !c) || (hasK && !k) ? note : null;
      break;
    }
  }
  products = products.slice(0, 8);
  const ai = await aiAnswer(question, ctx, products);
  return {
    answer: ai ?? builtInAnswer({ ...ctx, cats: used.c ? ctx.cats : [] }, products, cats, relaxed),
    products,
    context: ctx,
    more: listUrl(ctx, used.c, used.k),
    ai: !!ai,
  };
}
