import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gpuConfigured = Boolean(process.env.RUNPOD_API_KEY && process.env.RUNPOD_ENDPOINT_ID);
  const storageConfigured = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const workerConfigured = process.env.RUNPOD_WORKER_READY === 'true';

  return NextResponse.json({
    app: 'TrueVoice',
    status: 'online',
    gpuConfigured,
    storageConfigured,
    workerConfigured,
    trainingReady: gpuConfigured && storageConfigured && workerConfigured,
  });
}
