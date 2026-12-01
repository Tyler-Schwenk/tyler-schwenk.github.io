"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Card, Field, useInputClass, useLookClasses } from "./ui";

/**
 * A login form, in the current look (the admin page's, or the den's under a UiLookProvider). By default it's the admin's (the single admin
 * account, see pi/services/website-backend/app/routers/auth.py), with an email; the guest
 * dj page passes its own title and asks for a username instead.
 * @param props.login - Logs in; resolves to an error message, or null on success.
 * @param props.title - The heading.
 * @param props.usernameLabel - What the first field asks for: "Email" makes it an email field.
 * @param props.fullScreen - Centre it in the whole screen (the admin page); false sits it inside a page (the den's dj admin).
 */
export default function LoginScreen({
  login,
  title = "Admin",
  usernameLabel = "Email",
  fullScreen = true,
}: {
  login: (username: string, password: string) => Promise<string | null>;
  title?: string;
  usernameLabel?: string;
  fullScreen?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const look = useLookClasses();
  const inputClass = useInputClass();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(await login(email.trim(), password));
    setBusy(false);
  };

  return (
    <div className={`flex items-center justify-center p-4 ${fullScreen ? "min-h-dvh" : ""}`}>
      <Card className="w-full max-w-sm p-6 sm:p-8">
        <h1 className={`text-2xl font-bold ${look.heading}`}>{title}</h1>
        <p className={`mb-6 mt-1 text-sm ${look.subtle}`}>tyler-schwenk.com</p>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label={usernameLabel} htmlFor="login-email">
            <input
              id="login-email"
              type={usernameLabel === "Email" ? "email" : "text"}
              autoCapitalize="none"
              autoComplete="username"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          <Field label="Password" htmlFor="login-password">
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>
          <Button type="submit" variant="primary" className="mt-2 w-full" disabled={busy}>
            {busy ? "Logging in..." : "Log in"}
          </Button>
          {error && <p className={`px-3 py-2 text-sm ${look.flash} ${look.flashTones.error}`}>{error}</p>}
        </form>
        <Link href="/" className={`mt-6 block text-center text-sm ${look.subtle} hover:underline`}>
          Back to the site
        </Link>
      </Card>
    </div>
  );
}
