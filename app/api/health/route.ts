import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const gpuConfigured = Boolean(process.env.RUNPOD_API_KEY && process.env.RUNPOD_ENDPOINT_ID);
  const storageConfigured = Boolean(
    process.env.S3_ENDPOINT_URL &&
    process.env.S3_BUCKET &&
    process.env.S3_ACCESS_KEY_ID &&
    process.env.S3_SECRET_ACCESS_KEY
  );

  return NextResponse.json({
    app: 'TrueVoice',
    status: 'online',
    gpuConfigured,
    storageConfigured,
    trainingReady: gpuConfigured && storageConfigured,
  });
}
