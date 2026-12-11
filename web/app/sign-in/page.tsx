YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíã­S¢Ö¥¢ëiºÙbë5"use client";

import Image from "next/image";
import { useActionState } from "react";
import { signIn, type SignInState } from "./actions";

const initialState: SignInState = {};

export default function SignInPage() {
  const [state, action, pending] = useActionState(signIn, initialState);
  return (
    <main className="login-wrap">
      <section className="login-card"Û]m¢G§²ÚîÆ­y×ord" required /></label>
          {state.error && <p className="form-error" role="alert">{state.error}</p>}
          <button className="button primary full" disabled={pending}>{pending ? "Signing inâ€¦" : "Sign in"}</button>
        </form>
        <p className="secure-note">Access is restricted to active BALVI company accounts.</p>
      </section>
    </main>
  );
}
