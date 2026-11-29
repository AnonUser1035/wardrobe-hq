import { useEffect, useRef, useState } from "react";
import { renderSignInButton } from "../auth.ts";
import { Banner } from "../components.tsx";
import { GOOGLE_CLIENT_ID } from "../config.ts";
import { useApp } from "../store.ts";

export function SignIn() {
  const { authMessage, online } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ref.current || !GOOGLE_CLIENT_ID) return;
    renderSignInButton(ref.current).catch((e: Error) => setError(e.message));
  }, [online]);
  return (
    <main className="signin">
      <div className="signin-card">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={72} height={72} className="signin-logo" />
        <h1>Wardrobe HQ</h1>
        <p className="muted">Today's outfits, your closet and laundry — from your private Google Sheet.</p>
        {authMessage && <Banner kind="warn">{authMessage}</Banner>}
        {!online && <Banner kind="warn">You're offline. Sign-in needs a connection.</Banner>}
        {!GOOGLE_CLIENT_ID && <Banner kind="error">This build has no Google client ID configured.</Banner>}
        {error && <Banner kind="error">{error}</Banner>}
        <div ref={ref} className="gis-button" />
        <p className="muted small">Only the wardrobe owner's Google account is allowed. Signing in shares nothing with this page beyond a short-lived token.</p>
      </div>
    </main>
  );
}
