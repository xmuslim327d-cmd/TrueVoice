"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import {
  Activity, AudioLines, ArrowDownToLine, ArrowUpRight, Check, ChevronDown,
  CircleHelp, Clock3, Cloud, Cpu, FileAudio, FileCheck2, FolderOpen,
  Gauge, HardDrive, Headphones, Info, Layers3, Mic2, Plus, Radio,
  Settings2, ShieldCheck, Sparkles, Trash2, UploadCloud, X, Zap
} from "lucide-react";

type AudioFile = { id: string; file: File; pathname?: string; status: "uploading" | "uploaded" | "failed" };
const MAX_FILE_BYTES = 120 * 1000 * 1000;
type Health = { gpuConfigured: boolean; storageConfigured: boolean; trainingReady: boolean; workerOnline?: boolean; gpuName?: string | null };
type TrainingJob = { jobId: string; status: string; stage: string; progress: number; error?: string | null; downloadReady?: boolean };

const formatBytes = (bytes: number) => {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3);
  return `${(bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`;
};

export default function Home() {
  const [files, setFiles] = useState<AudioFile[]>([]);
  const [modelName, setModelName] = useState("My Voice Model");
  const [epochs, setEpochs] = useState(200);
  const [batchSize, setBatchSize] = useState(8);
  const [sampleRate, setSampleRate] = useState("40kHz");
  const [version, setVersion] = useState("v2");
  const [health, setHealth] = useState<Health | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [notice, setNotice] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [job, setJob] = useState<TrainingJob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/health").then(r => r.json()).then(setHealth).catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!job || ["COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"].includes(job.status)) return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/train/${job.jobId}`, { cache: "no-store" });
        const data = await response.json();
        if (response.ok) setJob(data);
        else setNotice(data.error || "Could not refresh training status.");
      } catch { setNotice("Connection lost while checking training status."); }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [job?.jobId, job?.status]);

  const totalBytes = useMemo(() => files.reduce((sum, item) => sum + item.file.size, 0), [files]);
  const addFiles = (incoming: FileList | File[]) => {
    const selected = Array.from(incoming);
    const supported = selected.filter(file => /\.(wav|mp3|flac|m4a|ogg|aac)$/i.test(file.name));
    const tooLarge = supported.filter(file => file.size > MAX_FILE_BYTES);
    const accepted = supported.filter(file => file.size <= MAX_FILE_BYTES);
    const unsupported = selected.length - supported.length;

    for (const file of accepted) {
      const id = `${crypto.randomUUID()}-${file.name}`;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
      setFiles(current => [...current, { id, file, status: "uploading" }]);
      upload(`datasets/${crypto.randomUUID()}/${safeName}`, file, {
        access: "private",
        handleUploadUrl: "/api/upload",
        multipart: true,
      }).then(blob => {
        setFiles(current => current.map(item => item.id === id ? { ...item, pathname: blob.pathname, status: "uploaded" } : item));
      }).catch(error => {
        setFiles(current => current.map(item => item.id === id ? { ...item, status: "failed" } : item));
        setNotice(error instanceof Error ? `Upload failed for ${file.name}: ${error.message}` : `Upload failed for ${file.name}.`);
      });
    }

    const messages: string[] = [];
    if (tooLarge.length) messages.push(`${tooLarge.length} file(s) exceed the 120 MB per-file limit.`);
    if (unsupported) messages.push(`${unsupported} unsupported file(s) skipped. Use WAV, MP3, FLAC, M4A, OGG or AAC.`);
    if (accepted.length) messages.push(`${accepted.length} file(s) uploading to private storage.`);
    setNotice(messages.join(" "));
  };

  const removeFile = (id: string) => setFiles(current => current.filter(item => item.id !== id));

  const startTraining = async () => {
    if (!consentAccepted) { setNotice("Confirm that every speaker has agreed to this training."); return; }
    if (files.some(item => item.status !== "uploaded" || !item.pathname)) { setNotice("Wait until every audio file has finished uploading."); return; }
    setNotice("Submitting your training job…");
    try {
      const response = await fetch("/api/train", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelName, epochs, batchSize, sampleRate: sampleRate.replace("Hz", ""), version,
          datasets: files.map(item => item.pathname), consentConfirmed: true,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start training.");
      setJob({ jobId: data.jobId, status: data.status, stage: data.stage, progress: 0 });
      setNotice("Training job submitted. The GPU worker will start when available.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not submit training job.");
    }
  };

  const ready = Boolean(health?.trainingReady);
  const uploadsReady = files.length > 0 && files.every(item => item.status === "uploaded" && Boolean(item.pathname));
  const terminalJob = Boolean(job && ["COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"].includes(job.status));

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="TrueVoice home">
          <span className="brand-mark"><AudioLines size={21} strokeWidth={2.1} /></span>
          <span>True<span className="brand-accent">Voice</span><small>VOICE MODEL STUDIO</small></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav">
          <a className="nav-item active" href="#studio"><Layers3 size={17}/> <span>Studio</span><span className="nav-dot"/></a>
          <a className="nav-item" href="#jobs"><Activity size={17}/> <span>Training jobs</span></a>
          <a className="nav-item" href="#models"><FolderOpen size={17}/> <span>My models</span><span className="soon">SOON</span></a>
        </nav>
        <div className="sidebar-bottom">
          <div className="gpu-card">
            <div className="gpu-card-top"><span className="status-pulse"/><span>COMPUTE STATUS</span></div>
            <strong>{ready ? "GPU connected" : "GPU not connected"}</strong>
            <p>{ready ? (health?.gpuName || "CUDA GPU") + " connected with private storage." : "Configure the authenticated GPU worker to enable training."}</p>
            <div className="gpu-meter"><span style={{width: ready ? "100%" : "8%"}}/></div>
            <div className="gpu-card-foot"><span>ON-DEMAND</span><span>{ready ? "READY" : "OFFLINE"}</span></div>
          </div>
          <div className="sidebar-footer"><ShieldCheck size={14}/> Private workspace · v0.1.0</div>
        </div>
      </aside>

      <section className="main-area" id="studio">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>Studio</strong></div>
          <div className="topbar-right">
            <span className="private-pill"><span/> PRIVATE WORKSPACE</span>
            <button className="icon-button" aria-label="Help"><CircleHelp size={18}/></button>
            <div className="avatar">TV</div>
          </div>
        </header>

        <div className="content">
          <section className="hero">
            <div>
              <div className="eyebrow"><Sparkles size={13}/> MODEL TRAINING WORKSPACE</div>
              <h1>Build a voice model<span>.</span></h1>
              <p>Upload clean recordings, configure your training, and export your model files.</p>
            </div>
            <div className="hero-orb"><div className="orb-ring ring-one"/><div className="orb-ring ring-two"/><AudioLines size={36}/><span className="orb-core"/></div>
          </section>

          <div className="notice-bar">
            <Info size={17}/>
            <div><strong>{ready ? "Training backend connected" : "GPU worker setup required"}</strong><span>{ready ? "Your dataset can be sent to the connected CUDA worker." : "Private uploads are ready. Configure the GPU worker URL and shared token to enable training."}</span></div>
            <span className="notice-tag">{ready ? "READY" : "SETUP REQUIRED"}</span>
          </div>

          <div className="studio-grid">
            <div className="left-column">
              <section className="panel">
                <div className="panel-heading">
                  <div className="step-icon"><span>01</span></div>
                  <div><h2>Voice dataset</h2><p>Upload recordings from a speaker who has agreed to model training.</p></div>
                  <span className="heading-state"><span className="state-dot"/> WAITING</span>
                </div>

                <div className="dropzone" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
                  <input ref={inputRef} type="file" accept=".wav,.mp3,.flac,.m4a,.ogg,.aac,audio/*" multiple hidden onChange={e => e.target.files && addFiles(e.target.files)}/>
                  <div className="upload-symbol"><UploadCloud size={23}/></div>
                  <strong>Drop your audio files here</strong>
                  <span>or <button className="text-button" onClick={() => inputRef.current?.click()}>browse files</button> from your device</span>
                  <small>WAV · MP3 · FLAC · M4A · OGG · AAC · MAX 120 MB PER FILE</small>
                </div>

                {files.length > 0 && <div className="file-list">
                  <div className="file-list-head"><span>SELECTED FILES ({files.length})</span><span>{formatBytes(totalBytes)} TOTAL</span></div>
                  {files.map(item => <div className="file-row" key={item.id}>
                    <div className="file-type"><FileAudio size={17}/></div>
                    <div className="file-meta"><strong>{item.file.name}</strong><span>{formatBytes(item.file.size)} · {item.status === "uploaded" ? "Private upload complete" : item.status === "failed" ? "Upload failed" : "Uploading…"}</span></div>
                    <span className="file-check">{item.status === "uploaded" ? <Check size={14}/> : item.status === "failed" ? <X size={14}/> : <Activity size={14}/>}</span>
                    <button className="remove-file" onClick={() => removeFile(item.id)} aria-label={`Remove ${item.file.name}`}><X size={15}/></button>
                  </div>)}
                </div>}
                <div className="dataset-tip"><Info size={14}/><span>Use clean, single-speaker recordings. Avoid background music, overlapping voices, and noisy audio.</span></div>
              </section>

              <section className="panel settings-panel">
                <div className="panel-heading">
                  <div className="step-icon"><span>02</span></div>
                  <div><h2>Training configuration</h2><p>Choose the baseline settings for your model.</p></div>
                </div>
                <label className="field-label" htmlFor="model-name">MODEL NAME</label>
                <input id="model-name" className="text-input" value={modelName} maxLength={48} onChange={e => setModelName(e.target.value)} placeholder="e.g. My Voice Model"/>
                <div className="form-grid">
                  <div><label className="field-label" htmlFor="epochs">TRAINING EPOCHS</label><select id="epochs" className="select-input" value={epochs} onChange={e => setEpochs(Number(e.target.value))}><option value={100}>100 epochs</option><option value={200}>200 epochs</option><option value={300}>300 epochs</option><option value={400}>400 epochs</option></select></div>
                  <div><label className="field-label" htmlFor="batch">BATCH SIZE</label><select id="batch" className="select-input" value={batchSize} onChange={e => setBatchSize(Number(e.target.value))}><option value={2}>2</option><option value={4}>4</option><option value={6}>6</option><option value={8}>8</option><option value={12}>12</option><option value={16}>16</option></select></div>
                  <div><label className="field-label" htmlFor="sample-rate">SAMPLE RATE</label><select id="sample-rate" className="select-input" value={sampleRate} onChange={e => setSampleRate(e.target.value)}><option disabled={version === "v2"}>40kHz</option><option>48kHz</option><option>32kHz</option></select></div>
                  <div><label className="field-label" htmlFor="version">MODEL VERSION</label><select id="version" className="select-input" value={version} onChange={e => { setVersion(e.target.value); if (e.target.value === "v2" && sampleRate === "40kHz") setSampleRate("48kHz"); }}><option>v2</option><option>v1</option></select></div>
                </div>
                <button className="advanced-toggle" onClick={() => setShowAdvanced(v => !v)}><Settings2 size={15}/> Advanced settings <ChevronDown size={15} className={showAdvanced ? "rotate" : ""}/></button>
                {showAdvanced && <div className="advanced-box"><div><span>Pitch guidance</span><strong>Enabled by default</strong></div><div><span>Feature extraction</span><strong>HuBERT · CUDA</strong></div><div><span>Index generation</span><strong>After training</strong></div></div>}
              </section>
            </div>

            <div className="right-column">
              <section className="panel summary-panel">
                <div className="summary-heading"><div><div className="eyebrow">03 / REVIEW</div><h2>Training summary</h2></div><Gauge size={20}/></div>
                <div className="summary-model"><div className="model-avatar"><Mic2 size={22}/></div><div><strong>{modelName || "Untitled model"}</strong><span>RVC {version} · {sampleRate}</span></div></div>
                <div className="summary-line"><span>Audio files</span><strong>{files.length}</strong></div>
                <div className="summary-line"><span>Dataset size</span><strong>{formatBytes(totalBytes)}</strong></div>
                <div className="summary-line"><span>Training epochs</span><strong>{epochs}</strong></div>
                <div className="summary-line"><span>Batch size</span><strong>{batchSize}</strong></div>
                <div className="summary-line"><span>Compute</span><strong className="cyan-text">On-demand GPU</strong></div>
                <div className="summary-divider"/>
                <div className="cost-note"><Zap size={15}/><span>GPU compute starts only when a job is submitted. Actual usage is billed by the compute provider.</span></div>
                <button className="start-button" disabled={!uploadsReady || !modelName.trim() || !ready || !consentAccepted || Boolean(job && !terminalJob)} onClick={startTraining}> <AudioLines size={17}/> Start training <ArrowUpRight size={16}/></button>
                <div className="button-hint">{!ready ? "Connect the GPU worker to start" : !uploadsReady ? "Wait for all uploads to finish" : !consentAccepted ? "Confirm speaker permission first" : job && !terminalJob ? "A training job is already running" : "Ready to submit a training job"}</div>
              </section>

              {job && <section className="panel export-panel" id="jobs">
                <div className="export-title"><div className="export-icon"><Activity size={17}/></div><div><h3>Training job</h3><p>{job.stage || job.status}</p></div><span className="pending-label">{job.status}</span></div>
                <div className="summary-line"><span>Progress</span><strong>{job.progress || 0}%</strong></div>
                <div className="gpu-meter"><span style={{width: `${job.progress || 0}%`}}/></div>
                {job.error && <p className="export-note">{job.error}</p>}
                {job.downloadReady && <a className="start-button" href={`/api/models/download/${job.jobId}`}> <ArrowDownToLine size={17}/> Download model ZIP <ArrowUpRight size={16}/></a>}
                {terminalJob && job.status !== "COMPLETED" && <button className="text-button" onClick={() => setJob(null)}>Dismiss job</button>}
              </section>}

              <section className="panel export-panel" id="models">
                <div className="export-title"><div className="export-icon"><ArrowDownToLine size={17}/></div><div><h3>Model exports</h3><p>Files generated after successful training.</p></div></div>
                <div className="export-file"><div className="export-file-icon">ZIP</div><div><strong>Complete model bundle</strong><span>model.pth · model.index · README.txt</span></div><span className="pending-label">PENDING</span></div>
                <p className="export-note">The completed training job provides one private ZIP download containing the checkpoint, retrieval index and README.</p>
              </section>

              <section className="privacy-card"><ShieldCheck size={18}/><div><strong>Consent-first training</strong><p>Only upload your own recordings or audio from speakers who have explicitly agreed to this use. Do not use the model to impersonate someone or mislead listeners.</p><label className="consent-check"><input type="checkbox" checked={consentAccepted} onChange={e => setConsentAccepted(e.target.checked)}/> I confirm I have permission to train on every voice in this dataset.</label></div></section>
            </div>
          </div>

          <footer className="page-footer"><span>TRUEVOICE <b>·</b> PRIVATE VOICE MODEL STUDIO</span><span>BUILT FOR CONTROL <span className="footer-dot">●</span></span></footer>
          {notice && <div className="toast"><Info size={16}/>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
        </div>
      </section>
    </main>
  );
}
