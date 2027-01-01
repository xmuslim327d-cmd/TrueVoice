import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const workerUrl = process.env.WORKER_API_URL?.replace(/\/+$/, "");
  const workerToken = process.env.WORKER_API_TOKEN;
  const storageConfigured = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const workerConfigured = Boolean(workerUrl && workerToken);

  let workerOnline = false;
  let gpuAvailable = false;
  let gpuName: string | null = null;

  if (workerUrl && workerToken) {
    try {
      const response = await fetch(workerUrl + "/health", {
        headers: { Authorization: "Bearer " + workerToken },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const data = await response.json();
        workerOnline = data.ok === true;
        gpuAvailable = data.gpuAvailable === true;
        gpuName = typeof data.gpuName === "string" ? data.gpuName : null;
      }
    } catch {
      workerOnline = false;
    }
  }

  return NextResponse.json({
    app: "TrueVoice",
    status: "online",
    gpuConfigured: workerConfigured && workerOnline && gpuAvailable,
    workerConfigured,
    workerOnline,
    gpuAvailable,
    gpuName,
    storageConfigured,
    trainingReady: workerConfigured && workerOnline && gpuAvailable && storageConfigured,
  });
}
