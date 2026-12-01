import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { Link } from "react-router-dom";
import "./admin.css";

// Keep Cognito out of public pages and out of static pre-rendering. The initial
// server and browser output match; load the login code after hydration.
export function AdminRoute() {
  const [Page, setPage] = useState<ComponentType | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    document.documentElement.classList.remove("home-snap");
    document.title = "fishn — Owner access";
    void import("./AdminPage").then(
      (module) => { if (active) setPage(() => module.AdminPage); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, []);

  if (Page) return <Page />;
  return (
    <main id="main" className="owner-page">
      <div className="owner-card">
        <h1>Owner access</h1>
        <p role="status">{failed ? "The login page could not load. Refresh to try again." : "Loading sign in…"}</p>
        <Link to="/">Return to fishn</Link>
      </div>
    </main>
  );
}
