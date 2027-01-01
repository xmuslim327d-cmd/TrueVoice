import { get, put } from "@vercel/blob";

export type TrueVoiceJob = {
  id: string;
  runpodJobId: string;
  modelName: string;
  zipPathname: string;
  progressPathname: string;
  status: string;
  stage: string;
  progress: number;
  createdAt: string;
  updatedAt: string;
  error?: string;
};

const jobPath = (id: string) => `jobs/${id}.json`;

export async function saveJob(job: TrueVoiceJob) {
  await put(jobPath(job.id), JSON.stringify(job), {
    access: "private", addRandomSuffix: false, allowOverwrite: true,
    contentType: "application/json", cacheControlMaxAge: 0,
  });
}

export async function loadJob(id: string): Promise<TrueVoiceJob | null> {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return null;
  try {
    const result = await get(jobPath(id), { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return null;
    return JSON.parse(await new Response(result.stream).text()) as TrueVoiceJob;
  } catch { return null; }
}