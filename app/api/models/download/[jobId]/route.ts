import { issueSignedToken, presignUrl } from "@vercel/blob";
import { NextResponse } from "next/server";
import { loadJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = await loadJob(jobId);
  if (!job || job.status !== "COMPLETED" || !job.zipPathname) {
    return NextResponse.json({ error: "Model export is not ready." }, { status: 404 });
  }
  try {
    const token = await issueSignedToken({ pathname: job.zipPathname, operations: ["get"], validUntil: Date.now() + 5 * 60 * 1000 });
    const signed = await presignUrl(token, {
      operation: "get", pathname: job.zipPathname, access: "private",
      validUntil: Date.now() + 5 * 60 * 1000,
    });
    return NextResponse.redirect(signed.presignedUrl);
  } catch {
    return NextResponse.json({ error: "Could not create a secure download link." }, { status: 500 });
  }
}
