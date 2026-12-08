"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { buildBanknoteRings } from "@/lib/ui/thecash";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const isSignup = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const rings = useMemo(() => buildBanknoteRings(isSignup ? 5 : 2), [isSignup]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    if (isSignup) {
      const { error: signUpError } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setSubmitting(false);

      if (signUpError) {
        setError(signUpError.message ?? "Could not create account.");
        return;
      }

      router.push("/");
      router.refresh();
      return;
    }

    const { error: signInError } = await authClient.signIn.email({
      email: email.trim(),
      password,
    });
    setSubmitting(false);

    if (signInError) {
      setError(signInError.message ?? "Invalid email or password.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-110 flex-col justify-between px-5 py-8">
      <header className="flex items-center justify-between">
        <span className="tc-logo">#TheCash</span>
        <span className="tc-muted">Sri Lanka</span>
      </header>

      <main className="my-auto py-8">
        {/* Signature banknote header strip */}
        <div
          className="relative mb-8 h-28 w-full overflow-hidden rounded-[22px] p-5 text-white"
          style={{
            background: isSignup
              ? "linear-gradient(135deg, #12987A, #0B6E58)"
              : "linear-gradient(135deg, #3E5BD8, #243A9E)",
          }}
        >
          <svg
            viewBox="0 0 440 132"
            preserveAspectRatio="xMaxYMid slice"
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
          >
            {rings.map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.2}
                strokeWidth={0.8}
              />
            ))}
          </svg>
          <div className="relative flex h-full flex-col justify-between">
            <span className="text-[13px] opacity-90">Personal finance in LKR</span>
            <span className="tc-num text-[26px] font-medium">
              {isSignup ? "Start your ledger" : "Welcome back"}
            </span>
          </div>
        </div>

        <h1 className="text-[19px] font-semibold tracking-[-0.01em]">
          {isSignup ? "Create an account" : "Sign in"}
        </h1>
        <p className="mt-1 text-[14px] text-muted-ink">
          {isSignup
            ? "Track accounts, budgets, and bank SMS in seconds."
            : "Enter your email and password to open your wallet."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          {isSignup && (
            <div>
              <label
                htmlFor="auth-name"
                className="mb-1.5 block text-[13px] text-muted-ink"
              >
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                placeholder="Shamil"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-[13px] text-muted-ink"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-[13px] text-muted-ink"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              autoComplete={isSignup ? "new-password" : "current-password"}
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none placeholder:text-muted-ink"
            />
          </div>

          <p
            role="alert"
            aria-live="polite"
            className="min-h-5 text-[13px] font-medium text-over"
          >
            {error ?? ""}
          </p>

          <button
            type="submit"
            disabled={submitting}
            style={{ backgroundColor: "var(--ink)", color: "var(--paper)" }}
            className="w-full rounded-2xl py-3.5 text-[15px] font-semibold disabled:opacity-50"
          >
            {submitting
              ? isSignup
                ? "Creating account..."
                : "Signing in..."
              : isSignup
                ? "Create account"
                : "Sign in"}
          </button>
        </form>
      </main>

      <footer className="text-center text-[14px] text-muted-ink">
        {isSignup ? (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-ink underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to #TheCash?{" "}
            <Link href="/signup" className="font-medium text-ink underline">
              Create an account
            </Link>
          </>
        )}
      </footer>
    </div>
  );
}