"use client";

import { useState } from "react";
import { ArrowLeft, CheckCircle2, Cpu, LoaderCircle, ShieldCheck, XCircle } from "lucide-react";
import Link from "next/link";
import { runWebGpuSmokeTest, type LocalGpuCheck } from "@/lib/local-engine";

export default function EngineDiagnosticsPage() {
  const [result, setResult] = useState<LocalGpuCheck | null>(null);
  const [running, setRunning] = useState(false);

  async function runTest() {
    setRunning(true);
    setResult(null);
    try {
      setResult(await runWebGpuSmokeTest());
    } finally {
      setRunning(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#080b10", color: "#e8f0f7", padding: "32px 18px", fontFamily: "Arial, sans-serif" }}>
      <div style={{ width: "100%", maxWidth: 720, margin: "0 auto" }}>
        <Link href="/" style={{ color: "#8ba4b8", textDecoration: "none", display: "inline-flex", gap: 8, alignItems: "center", marginBottom: 32 }}>
          <ArrowLeft size={16}/> Back to TrueVoice
        </Link>
        <div style={{ border: "1px solid #1c3442", borderRadius: 18, padding: 24, background: "#0d141c" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, color: "#00d9ee", marginBottom: 14 }}>
            <Cpu size={22}/><span style={{ fontSize: 12, letterSpacing: 2, fontWeight: 700 }}>LOCAL ENGINE · MILESTONE 01</span>
          </div>
          <h1 style={{ fontSize: 30, margin: "0 0 10px" }}>WebGPU compute test</h1>
          <p style={{ color: "#9aabba", lineHeight: 1.6, margin: "0 0 24px" }}>
            This runs a small compute shader on your device GPU, reads the result back, and checks 256 values. It does not upload audio or start RVC training.
          </p>
          <button onClick={runTest} disabled={running} style={{ width: "100%", minHeight: 52, border: 0, borderRadius: 10, background: running ? "#17404a" : "#00d9ee", color: "#041116", fontWeight: 800, fontSize: 15, display: "flex", justifyContent: "center", alignItems: "center", gap: 10, opacity: running ? .8 : 1 }}>
            {running ? <><LoaderCircle size={18}/> Running GPU test…</> : <><Cpu size={18}/> Run local GPU test</>}
          </button>

          {result && <section aria-live="polite" style={{ marginTop: 22, padding: 18, borderRadius: 12, border: "1px solid " + (result.passed ? "#1c6b54" : "#704047"), background: result.passed ? "#0c211c" : "#251216" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", fontWeight: 800, marginBottom: 10 }}>
              {result.passed ? <CheckCircle2 color="#55dfaa"/> : <XCircle color="#ff7b86"/>}
              {result.passed ? "GPU compute passed" : "GPU compute failed"}
            </div>
            <p style={{ color: "#b8c8d2", lineHeight: 1.5 }}>{result.message}</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 16 }}>
              <div><small style={{ color: "#8196a5" }}>ADAPTER</small><div>{result.adapterName}</div></div>
              <div><small style={{ color: "#8196a5" }}>GPU TIME</small><div>{result.durationMs ? result.durationMs + " ms" : "—"}</div></div>
              <div><small style={{ color: "#8196a5" }}>VALUES VERIFIED</small><div>{result.valuesChecked}</div></div>
              <div><small style={{ color: "#8196a5" }}>AUDIO UPLOAD</small><div>None</div></div>
            </div>
          </section>}

          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 22, color: "#8196a5", fontSize: 13, lineHeight: 1.55 }}>
            <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 1 }}/>
            <span>All computation in this test runs in the browser. The test does not retain audio, access the microphone, or send data to a server.</span>
          </div>
        </div>
        <p style={{ color: "#718392", fontSize: 12, lineHeight: 1.6, marginTop: 18 }}>
          Important: passing proves that basic WebGPU compute works. It does not prove that the full RVC training pipeline, HuBERT feature extraction, pitch extraction, or model optimization can run on this iPhone.
        </p>
      </div>
    </main>
  );
}
