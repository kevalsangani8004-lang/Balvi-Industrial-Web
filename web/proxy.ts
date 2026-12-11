import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./lib/supabase/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: verified } = await supabase.auth.getClaims();
  const claims = verified?.claims;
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
