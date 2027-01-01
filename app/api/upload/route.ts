import { handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 120 * 1024 * 1024;
const ALLOWED_FILE = /^datasets\\/[a-zA-Z0-9-]+\\/[a-zA-Z0-9._-]+\\.(wav|mp3|flac|m4a|ogg|aac)$/i;

export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Private storage is not configured." }, { status: 503 });
  }

  try {
    const body = await request.json();
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!ALLOWED_FILE.test(pathname)) {
          throw new Error("Only supported audio files can be uploaded.");
        }

        return {
          allowedContentTypes: ["audio/*", "application/octet-stream"],
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ purpose: "truevoice-audio-dataset" }),
          ttlDays: 1,
        };
      },
      onUploadCompleted: async ({ blob }) => {
        console.info("TrueVoice private dataset upload completed", {
          pathname: blob.pathname,
          size: blob.size,
        });
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload authorization failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
