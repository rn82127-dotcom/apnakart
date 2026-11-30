"use server";
import { revalidatePath } from "next/cache";
import { getAdmin } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase";

async function setStatus(formData: FormData, status: "approved" | "rejected") {
  const admin = await getAdmin();
  if (!admin) throw new Error("Not authorised");
  const id = String(formData.get("id") || "");
  if (!id) return;
  const sb = getServiceClient();
  if (!sb) return; // mock mode: nothing to persist
  const { error } = await sb.from("products").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin");
  if (status === "approved") {
    revalidatePath("/");
    revalidatePath("/under-999");
  }
}

export async function approveProduct(formData: FormData) {
  await setStatus(formData, "approved");
}

export async function rejectProduct(formData: FormData) {
  await setStatus(formData, "rejected");
}
