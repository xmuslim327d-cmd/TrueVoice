import { NextResponse } from "next/server";
import { saveJob, loadJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = await loadJob(jobId);
  if (!job) return NextResponse.json({ error: "Training job not found." }, { status: 404 });
  if (!job.runpodJobId) return NextResponse.json(job);

  const apiKey = process.env.RUNPOD_API_KEY;
  const endpointId = process.env.RUNPOD_ENDPOINT_ID;
  if (!apiKey || !endpointId) return NextResponse.json({ error: "GPU worker configuration is missing." }, { status: 503 });

  try {
    const response = await fetch(`https://api.runpod.ai/v2/${endpointId}/status/${job.runpodJobId}`, {
      headers: { Authorization: `Bearer ${apiKey}` }, cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return NextResponse.json({ error: data.error || "Could not read RunPod job status." }, { status: response.status });

    job.status = String(data.status || job.status);
    job.updatedAt = new Date().toISOString();
    if (job.status === "IN_QUEUE") {
      job.stage = "Waiting for an available GPU";
      job.progress = Math.max(job.progress, 2);
    } else if (job.status === "IN_PROGRESS") {
      job.stage = "Training pipeline running on GPU";
      job.progress = Math.max(job.progress, 5);
    } else if (job.status === "COMPLETED") {
      const output = data.output || {};
      if (output.zipPathname !== job.zipPathname || output.ok !== true) {
        job.status = "FAILED";
        job.stage = "Export verification failed";
        job.error = output.error || "Worker did not confirm the expected model ZIP.";
      } else {
        job.stage = "Model ZIP ready";
        job.progress = 100;
      }
    } else if (["FAILED", "CANCELLED", "TIMED_OUT"].includes(job.status)) {
      job.stage = "Training did not complete";
      job.error = String(data.error || data.output?.error || job.status);
    }
    await saveJob(job);
    return NextResponse.json({
      jobId: job.id, modelName: job.modelName, status: job.status,
      stage: job.stage, progress: job.progress, error: job.error || null,
      downloadReady: job.status === "COMPLETED",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not refresh job status.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
