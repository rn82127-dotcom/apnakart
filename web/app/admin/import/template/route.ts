import { NextResponse } from "next/server";
import { getAdmin } from "@/lib/auth";
import { IMPORT_COLUMNS } from "@/lib/csv";

export const dynamic = "force-dynamic";

const EXAMPLES = [
  ["boAt Airdopes 141 Bluetooth TWS Earbuds", "boAt", "true-wireless-earbuds", "flipkart", "ACCG4Z8EXAMPLE1", "https://www.flipkart.com/p/itm-example", "899", "4490", "https://rukmini1.flixcart.com/image/416/416/example.jpeg", "true"],
  ["Gold Plated Jhumka Earrings for Women", "", "earrings", "snapdeal", "638901234567", "https://www.snapdeal.com/product/example/638901234567", "149", "499", "", "true"],
];

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export async function GET() {
  if (!(await getAdmin())) return new NextResponse("Not authorised", { status: 401 });
  const body = [IMPORT_COLUMNS.join(","), ...EXAMPLES.map((r) => r.map(cell).join(","))].join("\r\n") + "\r\n";
  return new NextResponse(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="apnakart-import-template.csv"', "Cache-Control": "no-store" },
  });
}
