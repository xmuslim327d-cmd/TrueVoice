import { randomUUID } from "node:crypto";
import { head, issueSignedToken, presignUrl } from "@vercel/blob";
import { NextResponse } from "next/server";
import { saveJob, type TrueVoiceJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 120 * 1000 * 1000;
const MAX_EPOCHS = new Set([100, 200, 300, 400]);
const MAX_BATCH = new Set([2, 4, 6, 8, 12, 16]);

export async function POST(request: Request) {
  const workerUrl = process.env.WORKER_API_URL?.replace(/\/+$/, "");
  const workerToken = process.env.WORKER_API_TOKEN;
  if (!workerUrl || !workerToken || !process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "GPU worker URL, worker token, or private storage is not configured." }, { status: 503 });
  }

  try {
    const body = await request.json();
    if (body.consentConfirmed !== true) return NextResponse.json({ error: "Confirm that every speaker has explicitly agreed to this training." }, { status: 400 });
    const modelName = String(body.modelName || "").trim().slice(0, 48);
    const epochs = Number(body.epochs);
    const batchSize = Number(body.batchSize);
    const sampleRate = String(body.sampleRate || "");
    const version = String(body.version || "");
    const datasets = Array.isArray(body.datasets) ? body.datasets : [];

    if (!modelName) return NextResponse.json({ error: "Enter a model name." }, { status: 400 });
    if (!MAX_EPOCHS.has(epochs) || !MAX_BATCH.has(batchSize)) return NextResponse.json({ error: "Invalid training configuration." }, { status: 400 });
    if (!["32k", "40k", "48k"].includes(sampleRate) || !["v1", "v2"].includes(version)) return NextResponse.json({ error: "Invalid RVC configuration." }, { status: 400 });
    if (version === "v2" && sampleRate === "40k") return NextResponse.json({ error: "RVC v2 supports 32 kHz or 48 kHz only." }, { status: 400 });
    if (!datasets.length || datasets.length > 80 || datasets.some((p: unknown) => typeof p !== "string" || !p.startsWith("datasets/"))) {
      return NextResponse.json({ error: "Upload between 1 and 80 audio files first." }, { status: 400 });
    }

    const datasetUrls: { url: string; name: string }[] = [];
    for (const pathname of datasets as string[]) {
      const metadata = await head(pathname);
      if (metadata.size > MAX_FILE_BYTES) return NextResponse.json({ error: "A dataset file exceeds the 120 MB limit." }, { status: 413 });
      const validUntil = Date.now() + 7 * 24 * 60 * 60 * 1000;
      const token = await issueSignedToken({ pathname, operations: ["get"], validUntil });
      const signed = await presignUrl(token, { operation: "get", pathname, access: "private", validUntil });
      datasetUrls.push({ url: signed.presignedUrl, name: pathname.split("/").pop() || "audio.wav" });
    }

    const id = randomUUID();
    const safeName = modelName.replace(/[^a-zA-Z0-9._-]+/g, "-") || "voice-model";
    const zipPathname = "models/" + id + "/" + safeName + ".zip";
    const progressPathname = "jobs/" + id + "-progress.json";
    const validUntil = Date.now() + 7 * 24 * 60 * 60 * 1000;

    const progressToken = await issueSignedToken({
      pathname: progressPathname, operations: ["put"], allowedContentTypes: ["application/json"],
      maximumSizeInBytes: 4096, validUntil,
    });
    const progressUpload = await presignUrl(progressToken, {
      operation: "put", pathname: progressPathname, access: "private",
      allowedContentTypes: ["application/json"], maximumSizeInBytes: 4096,
      allowOverwrite: true, ttlDays: 1, validUntil,
    });

    const putToken = await issueSignedToken({
      pathname: zipPathname, operations: ["put"], allowedContentTypes: ["application/zip"],
      maximumSizeInBytes: 2 * 1024 * 1024 * 1024, validUntil,
    });
    const upload = await presignUrl(putToken, {
      operation: "put", pathname: zipPathname, access: "private",
      allowedContentTypes: ["application/zip"], maximumSizeInBytes: 2 * 1024 * 1024 * 1024,
      validUntil,
    });

    const job: TrueVoiceJob = {
      id, workerJobId: "", modelName, zipPathname, progressPathname, status: "SUBMITTING",
      stage: "Submitting to GPU worker", progress: 0,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    await saveJob(job);

    try {
      const response = await fetch(workerUrl + "/jobs", {
        method: "POST",
        headers: { Authorization: "Bearer " + workerToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: id, modelName, epochs, batchSize, sampleRate, version,
          datasets: datasetUrls, outputUploadUrl: upload.presignedUrl, outputPathname: zipPathname,
          progressUploadUrl: progressUpload.presignedUrl,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.jobId) {
        throw new Error(result.detail || result.error || "GPU worker rejected the job (" + response.status + ").");
      }
      job.workerJobId = String(result.jobId);
      job.status = String(result.status || "IN_QUEUE");
      job.stage = String(result.stage || "Waiting for an available GPU");
      job.updatedAt = new Date().toISOString();
      await saveJob(job);
      return NextResponse.json({ jobId: id, status: job.status, stage: job.stage });
    } catch (error) {
      job.status = "FAILED";
      job.stage = "Could not submit to GPU worker";
      job.error = error instanceof Error ? error.message.slice(0, 1000) : "Could not submit training job.";
      job.updatedAt = new Date().toISOString();
      await saveJob(job);
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not submit training job.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
