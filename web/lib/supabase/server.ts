YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíÛ½¢Ö¥¢ëiºÙbë5import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) throw new Error("Supabase URL and publishable ÛKh‘éì¶»§q«^w\ÚX›RÙ^KÂˆÛÛÚÚY\ÎˆÂˆÙ][

HÂˆ™]\›ˆÛÛÚÚYTİÜ™K™Ù][

NÂˆKˆÙ][
ÛÛÚÚY\ÕÔÙ]
HÂˆHÂˆÛÛÚÚY\ÕÔÙ]™›Ü‘XXÚ

È˜[YK˜[YKÜ[ÛœÈJHOˆÛÛÚÚYTİÜ™KœÙ]
˜[YK˜[YKÜ[ÛœÊJNÂˆHØ]ÚÂˆËÈÙ\™\ˆÛÛ\Û™[ÈØ[››İÜš]HÛÛÚÚY\ÎÈ›ŞKÈ™Yœ™\Ú\ÈHÙ\ÜÚ[Û‹‚ˆBˆKˆKˆJNÂŸB