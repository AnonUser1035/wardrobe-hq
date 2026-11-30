import { useEffect, useState } from "react";
import { needsWash } from "@wardrobe/shared";
import { ApiError, api } from "./api.ts";
import { getToken, signOut } from "./auth.ts";
import { Banner, Icon, Spinner, Toasts } from "./components.tsx";
import { API_BASE } from "./config.ts";
import { deviceLocalDate, formatLocalDate, relativeAgo } from "./format.ts";
import { back, navigate, useRoute } from "./router.ts";
import { Closet, ItemDetail } from "./screens/Closet.tsx";
import { Laundry, Wash } from "./screens/Laundry.tsx";
import { Reconcile } from "./screens/Reconcile.tsx";
import { Settings } from "./screens/Settings.tsx";
import { SignIn } from "./screens/SignIn.tsx";
import { Today } from "./screens/Today.tsx";
import { getState, refresh, useApp } from "./store.ts";

const STALE_MS = 120_000;

export function App() {
  const { token, data, loadError, loading, online, pending, loadedAt } = useApp();
  const route = useRoute();

  useEffect(() => {
    if (token && !getState().data && !getState().loading) void refresh();
  }, [token]);

  useEffect(() => {
    const onVisible = () => {
      const s = getState();
      if (document.visibilityState === "visible" && s.token && (!s.loadedAt || Date.now() - s.loadedAt > STALE_MS)) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  if (!API_BASE) {
    return (
      <main className="signin">
        <div className="signin-card">
          <h1>Wardrobe HQ</h1>
          <Banner kind="error">This build has no API address configured.</Banner>
        </div>
      </main>
    );
  }
  if (!token) return <SignIn />;
  if (!data) {
    if (loadError) return <LoadError error={loadError} />;
    return (
      <main className="signin">
        <div className="signin-card">
          <Spinner label="Loading your wardrobe" />
          <p className="muted">Reading your sheet…</p>
        </div>
      </main>
    );
  }

  const [path, ...rest] = route.split("/").filter(Boolean);
  let screen: React.ReactNode;
  let title = formatLocalDate(deviceLocalDate(), { weekday: "long", month: "short", day: "numeric" });
  let tab = "today";
  switch (path) {
    case "closet":
      tab = "closet";
      title = "Closet";
      if (rest[0]) title = "";
      screen = rest[0] ? <ItemDetail id={decodeURIComponent(rest[0])} /> : <Closet />;
      break;
    case "laundry":
      tab = "laundry";
      title = rest[0] === "wash" ? "Out of the wash" : "Laundry";
      screen = rest[0] === "wash" ? <Wash /> : <Laundry />;
      break;
    case "settings":
      tab = "";
      title = "Settings";
      screen = <Settings />;
      break;
    case "reconcile":
      tab = "today";
      title = "What's available";
      screen = <Reconcile />;
      break;
    default:
      screen = <Today />;
  }
  const parent = path === "closet" && rest[0] ? "/closet" : path === "laundry" && rest[0] ? "/laundry" : path === "reconcile" ? "/today" : path === "settings" ? "/today" : null;
  const laundryCount = data.items.filter((i) => needsWash({ ...i.state, itemId: i.id })).length;

  return (
    <div className="app">
      <header className="top">
        <div className="top-title">
          {parent && (
            <button className="icon-btn" aria-label="Back" onClick={() => back(parent)}>
              <Icon name="back" />
            </button>
          )}
          {title && <h1>{title}</h1>}
        </div>
        <div className="top-actions">
          {pending > 0 && <span className="saving">Saving…</span>}
          {path !== "settings" && (
          <button className="icon-btn" aria-label="Refresh from sheet" onClick={() => void refresh()} disabled={loading}>
            {loading ? <Spinner label="Refreshing" /> : <Icon name="refresh" />}
          </button>
          )}
          {!parent && (
            <button className="icon-btn" aria-label="Settings" onClick={() => navigate("/settings")}>
              <Icon name="settings" />
            </button>
          )}
        </div>
      </header>
      {!online && (
        <div className="offline-bar" role="status">
          <Icon name="offline" size={18} /> Offline — showing data from {loadedAt ? relativeAgo(loadedAt) : "earlier"}. Changes can't be saved until you reconnect.
        </div>
      )}
      <main className="content" key={path ?? "today"}>
        {screen}
      </main>
      <nav className="tabs" aria-label="Main">
        <TabLink to="/today" name="shirt" label="Today" active={tab === "today"} />
        <TabLink to="/closet" name="hanger" label="Closet" active={tab === "closet"} />
        <TabLink to="/laundry" name="tub" label="Laundry" active={tab === "laundry"} badge={laundryCount || undefined} />
      </nav>
      <Toasts />
    </div>
  );
}

function TabLink({ to, name, label, active, badge }: { to: string; name: string; label: string; active: boolean; badge?: number }) {
  return (
    <a href={`#${to}`} className={`tab${active ? " on" : ""}`} aria-current={active ? "page" : undefined}>
      <span className="tab-icon">
        <Icon name={name} />
        {badge !== undefined && <span className="tab-count" aria-label={`${badge} in the wash`}>{badge}</span>}
      </span>
      <span>{label}</span>
    </a>
  );
}

function LoadError({ error }: { error: ApiError }) {
  const [who, setWho] = useState<{ sub: string; email: string | null } | null>(null);
  const needsIdentity = error.code === "forbidden" || error.code === "owner_not_configured";
  useEffect(() => {
    const t = getToken();
    if (needsIdentity && t) api.whoami(t).then(setWho).catch(() => undefined);
  }, [needsIdentity]);
  return (
    <main className="signin">
      <div className="signin-card stack">
        <h1>Wardrobe HQ</h1>
        <Banner kind="error">{error.message}</Banner>
        {error.code === "owner_not_configured" && who && (
          <p className="small">
            To finish setup, set the Worker secret <code>OWNER_GOOGLE_SUB</code> to your Google account ID: <code className="select">{who.sub}</code>
          </p>
        )}
        {error.code === "forbidden" && who && <p className="small muted">Signed in as {who.email ?? "an unrecognised account"}.</p>}
        <div className="row-actions center">
          <button className="btn primary" onClick={() => void refresh()}>
            Try again
          </button>
          <button className="btn" onClick={() => signOut()}>
            Use a different account
          </button>
        </div>
      </div>
    </main>
  );
}
