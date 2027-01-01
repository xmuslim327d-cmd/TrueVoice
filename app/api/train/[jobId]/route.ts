import { NextResponse } from "next/server";
import { saveJob, loadJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = await loadJob(jobId);
  if (!job) return NextResponse.json({ error: "Training job not found." }, { status: 404 });
  if (!job.workerJobId) {
    return NextResponse.json({
      jobId: job.id, modelName: job.modelName, status: job.status,
      stage: job.stage, progress: job.progress, error: job.error || null,
      downloadReady: false,
    });
  }

  const workerUrl = process.env.WORKER_API_URL?.replace(/\/+$/, "");
  const workerToken = process.env.WORKER_API_TOKEN;
  if (!workerUrl || !workerToken) return NextResponse.json({ error: "GPU worker configuration is missing." }, { status: 503 });

  try {
    const response = await fetch(workerUrl + "/jobs/" + encodeURIComponent(job.workerJobId), {
      headers: { Authorization: "Bearer " + workerToken },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 404) {
        job.status = "FAILED";
        job.stage = "Worker job unavailable";
        job.error = "The worker no longer has this job in memory. It may have restarted during training.";
        job.updatedAt = new Date().toISOString();
        await saveJob(job);
        return NextResponse.json({
          jobId: job.id, modelName: job.modelName, status: job.status,
          stage: job.stage, progress: job.progress, error: job.error,
          downloadReady: false,
        });
      }
      return NextResponse.json({ error: data.detail || "Could not read GPU worker job status." }, { status: response.status });
    }

    job.status = String(data.status || job.status);
    job.stage = String(data.stage || job.stage);
    job.progress = Math.max(0, Math.min(100, Number(data.progress ?? job.progress)));
    if (job.status === "COMPLETED") {
      const output = data.output || {};
      if (output.zipPathname !== job.zipPathname || output.ok !== true) {
        job.status = "FAILED";
        job.stage = "Export verification failed";
        job.error = output.error || "Worker did not confirm the expected model ZIP.";
      } else {
        job.stage = "Model ZIP ready";
        job.progress = 100;
      }
    } else if (job.status === "FAILED") {
      job.stage = "Training did not complete";
      job.error = String(data.error || "GPU worker reported a failure.");
    }
    job.updatedAt = new Date().toISOString();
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
