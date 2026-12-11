import { redirect } from "next/navigation";

export default function HomePage() {
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)redirect("/setup");
  redirect("/erp");
}
