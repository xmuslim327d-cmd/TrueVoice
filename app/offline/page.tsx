import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="app-shell" style={{ minHeight: "100svh", display: "grid", placeItems: "center", padding: 24 }}>
      <section className="panel" style={{ width: "min(100%, 440px)", textAlign: "center" }}>
        <div className="brand-mark" style={{ margin: "0 auto 18px" }}>TV</div>
        <div className="eyebrow" style={{ justifyContent: "center" }}>OFFLINE MODE</div>
        <h1 style={{ fontSize: 28, margin: "14px 0" }}>You are offline<span>.</span></h1>
        <p style={{ color: "#8995a2", lineHeight: 1.7, fontSize: 13 }}>
          Reconnect to the internet and reopen TrueVoice. Audio selected in a previous browser session may no longer be available.
        </p>
        <Link className="start-button" href="/" style={{ marginTop: 22 }}>Try again</Link>
      </section>
    </main>
  );
}
