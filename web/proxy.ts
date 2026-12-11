import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) return response;

  const supabase = createServerClient(url, publishableKey, {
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
