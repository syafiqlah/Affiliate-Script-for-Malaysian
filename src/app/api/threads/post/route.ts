import { NextResponse } from "next/server";

type RequestBody = {
  text: string;
};

const THREADS_ACCESS_TOKEN = process.env.THREADS_ACCESS_TOKEN;
const THREADS_USER_ID = process.env.THREADS_USER_ID;
const GRAPH_BASE = "https://graph.threads.net/v1.0";

// Post single text to Threads with retry logic
async function publishWithRetry(text: string, maxRetries = 3): Promise<string> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Threads API has 500 character limit per post.
      const content = text.trim().slice(0, 500);

      // Step 1: Create media container (TEXT)
      const createRes = await fetch(`${GRAPH_BASE}/${THREADS_USER_ID}/threads`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          media_type: "TEXT",
          text: content,
          access_token: THREADS_ACCESS_TOKEN as string,
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        throw new Error(createData.error?.message || "Gagal buat container Threads.");
      }

      // Step 2: Publish container
      const publishRes = await fetch(`${GRAPH_BASE}/${THREADS_USER_ID}/threads_publish`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          creation_id: createData.id,
          access_token: THREADS_ACCESS_TOKEN as string,
        }),
      });

      const publishData = await publishRes.json();
      if (!publishRes.ok || !publishData.id) {
        throw new Error(publishData.error?.message || "Gagal publish ke Threads.");
      }

      return publishData.id as string;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Don't retry on auth/permission errors
      if (lastError.message.includes("Invalid") ||
          lastError.message.includes("permission") ||
          lastError.message.includes("unauthorized") ||
          lastError.message.includes("access_token") ||
          lastError.message.includes("rate limit") ||
          lastError.message.includes("Too Many Requests")) {
        throw lastError;
      }

      // If this was the last attempt, throw
      if (attempt === maxRetries) {
        throw lastError;
      }

      // Wait before retry with exponential backoff: 2s, 4s, 8s
      const waitTime = Math.pow(2, attempt + 1) * 1000;
      console.log(`Threads single post failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${waitTime}ms:`, lastError.message);
      await new Promise((r) => setTimeout(r, waitTime));
    }
  }

  throw lastError;
}

export async function POST(req: Request) {
  if (!THREADS_ACCESS_TOKEN || !THREADS_USER_ID) {
    return NextResponse.json(
      {
        error: "MISSING_CONFIG",
        message:
          "THREADS_ACCESS_TOKEN atau THREADS_USER_ID belum di-set. Buka SETUP_THREADS_API.txt untuk panduan setup.",
      },
      { status: 500 }
    );
  }

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_BODY", message: "Bad request." }, { status: 400 });
  }

  const { text } = body;
  if (!text || text.trim().length === 0) {
    return NextResponse.json({ error: "NO_TEXT", message: "Teks post diperlukan." }, { status: 400 });
  }

  try {
    const postId = await publishWithRetry(text);

    return NextResponse.json({
      success: true,
      post_id: postId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal publish ke Threads.";
    console.error("Threads single post failed:", err);
    return NextResponse.json({ error: "PUBLISH_FAILED", message }, { status: 502 });
  }
}