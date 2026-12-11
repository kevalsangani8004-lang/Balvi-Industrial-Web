"use client";

import Image from "next/image";
import { useActionState } from "react";
import { signIn, type SignInState } from "./actions";

const initialState: SignInState = {};

export default function SignInPage() {
  const [state, action, pending] = useActionState(signIn, initialState);
  return (
    <main className="login-wrap">
      <section className="login-card">
        <div className="brand-lockup"><Image src="/balvi.ico" alt="BALVI logo" width={39} height={39} unoptimized className="brand-logo"/><span><b>BALVI</b><small>INDUSTRIAL CORPORATION</small></span></div>
        <p className="eyebrow">COMPANY ERP</p>
        <h1>Sign in to BALVI ERP</h1>
        <p className="muted">Use the account created by your BALVI administrator.</p>
        <form action={action} className="form-stack">
          <label>Email address<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          {state.error && <p className="form-error" role="alert">{state.error}</p>}
          <button className="button primary full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="secure-note">Access is restricted to active BALVI company accounts.</p>
      </section>
    </main>
  );
}
