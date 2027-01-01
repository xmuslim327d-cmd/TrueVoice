import { handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 120 * 1000 * 1000;
const ALLOWED_EXTENSIONS = new Set(["wav", "mp3", "flac", "m4a", "ogg", "aac"]);

function isAllowedDatasetPath(pathname: string) {
  const parts = pathname.split("/");
  if (parts.length !== 3 || parts[0] !== "datasets") return false;
  if (!/^[a-zA-Z0-9-]+$/.test(parts[1])) return false;
  if (!/^[a-zA-Z0-9._-]+$/.test(parts[2])) return false;
  const extension = parts[2].split(".").pop()?.toLowerCase();
  return Boolean(extension && ALLOWED_EXTENSIONS.has(extension));
}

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
        if (!isAllowedDatasetPath(pathname)) {
          throw new Error("Only supported audio files can be uploaded.");
        }

        return {
          allowedContentTypes: ["audio/*", "application/octet-stream"],
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ purpose: "truevoice-audio-dataset" }),
          ttlDays: 7,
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
