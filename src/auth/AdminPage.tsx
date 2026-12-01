import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { confirmSignIn, signIn } from "aws-amplify/auth";
import type { SignInOutput } from "aws-amplify/auth";
import { AuthProvider, useAuth } from "./AuthProvider";
import { authConfigured } from "./config";

function describeError(error: unknown) {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAuthorizedException" || name === "UserNotFoundException") {
    return "Unable to sign in. Check your email and password. Your temporary password may have expired.";
  }
  if (name === "InvalidPasswordException" || name === "PasswordHistoryPolicyViolationException") {
    return "Choose a new password that meets your Cognito account’s password requirements.";
  }
  if (name === "TooManyRequestsException" || name === "LimitExceededException") {
    return "Too many attempts. Wait a few minutes before trying again.";
  }
  if (name === "NetworkError" || name === "TypeError") {
    return "Unable to reach the sign-in service. Check your connection and try again.";
  }
  return "Unable to complete sign-in. Try again or contact the site owner.";
}

function OwnerLogin() {
  const { status, isAdmin, refresh, logout } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [step, setStep] = useState<"login" | "newPassword" | "unsupported">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const passwordInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === "newPassword") passwordInput.current?.focus();
  }, [step]);

  async function acceptResult(result: SignInOutput) {
    if (result.isSignedIn) {
      setStep("login");
      await refresh();
    } else if (result.nextStep.signInStep === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED"
      && !result.nextStep.missingAttributes?.length) {
      setStep("newPassword");
    } else {
      setStep("unsupported");
      setError("This account needs an additional sign-in step. Contact the site owner to review its authentication settings.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (step === "newPassword" && password !== confirmation) {
      setError("The new passwords don’t match.");
      return;
    }
    setBusy(true);
    try {
      const result = step === "newPassword"
        ? await confirmSignIn({ challengeResponse: password })
        : await signIn({ username: email.trim(), password, options: { authFlowType: "USER_SRP_AUTH" } });
      await acceptResult(result);
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setPassword("");
      setConfirmation("");
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    setError("");
    try {
      await logout();
      setStep("login");
      setPassword("");
      setConfirmation("");
    } catch {
      setError("Unable to clear this session. Please try signing out again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-page">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="owner-header">
        <Link className="wordmark" to="/" aria-label="fishn home">fishn<span className="brand-dot">.</span></Link>
        <Link to="/">Return to the water ↗</Link>
      </header>
      <main id="main" className="owner-main">
        <span className="eyebrow">A little behind the scenes</span>
        <h1>Owner <em>access.</em></h1>
        <section className="owner-card" aria-label="Owner account">
          {!authConfigured ? <>
            <h2>Login isn’t configured yet</h2>
            <p>Contact the site owner to finish setting up sign in.</p>
          </> : status === "checking" ? <p role="status">Checking your session…</p>
            : status === "authenticated" ? <>
              <h2>{isAdmin ? "You’re signed in." : "Admin access required"}</h2>
              <p>{isAdmin
                ? "Your owner account is verified. Journal management will be added in a later step."
                : "This account is signed in, but does not have permission to administer fishn."}</p>
              <button className="owner-primary" disabled={busy} onClick={() => void reset()}>
                {busy ? "Signing out…" : "Sign out"}
              </button>
            </> : status === "error" ? <>
              <h2>Session could not be verified</h2>
              <p>Owner access is unavailable. Check your connection and retry, or sign out to start again.</p>
              <button className="owner-primary" onClick={() => void refresh()}>Retry verification</button>
              <button className="owner-secondary" disabled={busy} onClick={() => void reset()}>Sign out</button>
            </> : step === "unsupported" ? <>
              <h2>Additional account setup required</h2>
              <button className="owner-primary" disabled={busy} onClick={() => void reset()}>Back to sign in</button>
            </> : <form onSubmit={submit}>
              <h2>{step === "newPassword" ? "Choose your password" : "Welcome back."}</h2>
              <p>{step === "newPassword"
                ? "Replace your temporary password. Use at least 8 characters, including uppercase and lowercase letters, a number, and a symbol."
                : "Sign in with your approved owner account. Public registration is closed."}</p>
              {step === "login" && <>
                <label htmlFor="owner-email">Email address</label>
                <input id="owner-email" type="email" autoComplete="username" required disabled={busy}
                  value={email} onChange={(event) => setEmail(event.target.value)} />
              </>}
              <label htmlFor="owner-password">{step === "newPassword" ? "New password" : "Password"}</label>
              <input ref={passwordInput} id="owner-password" type="password" required disabled={busy}
                autoComplete={step === "newPassword" ? "new-password" : "current-password"}
                minLength={step === "newPassword" ? 8 : undefined}
                value={password} onChange={(event) => setPassword(event.target.value)} />
              {step === "newPassword" && <>
                <label htmlFor="owner-confirmation">Confirm new password</label>
                <input id="owner-confirmation" type="password" autoComplete="new-password" required minLength={8}
                  disabled={busy} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </>}
              <button className="owner-primary" type="submit" disabled={busy}>
                {busy ? "Please wait…" : step === "newPassword" ? "Set password and sign in" : "Sign in"}
              </button>
              {step === "newPassword" && <button className="owner-secondary" type="button" disabled={busy}
                onClick={() => void reset()}>Back to sign in</button>}
            </form>}
          {error && <p className="owner-error" role="alert">{error}</p>}
        </section>
        <p className="owner-footnote">Outside, together. Ontario, Canada.</p>
      </main>
    </div>
  );
}

export function AdminPage() {
  return <AuthProvider><OwnerLogin /></AuthProvider>;
}
