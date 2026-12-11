YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíãm¢Ö¥¢ëiºÙbë5import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) ×½-¢G§²ÚîÆ­yĞ= verified?.claims;
  const path = request.nextUrl.pathname;
  if (path.startsWith("/erp") && !claims) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
  if (path === "/sign-in" && claims) {
    return NextResponse.redirect(new URL("/erp", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/erp/:path*", "/sign-in"],
};
