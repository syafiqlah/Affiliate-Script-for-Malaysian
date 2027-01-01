import { NextResponse } from "next/server";

type RequestBody = {
  threads: string[];
  reply_cta?: string;
};

const THREADS_ACCESS_TOKEN = process.env.THREADS_ACCESS_TOKEN;
const THREADS_USER_ID = process.env.THREADS_USER_ID;
const GRAPH_BASE = "https://graph.threads.net/v1.0";

// Post satu teks ke Threads. Kalau replyToId diberi, post sebagai reply
// kepada post tersebut (untuk buat rantai). Return published post id.
async function publishOne(text: string, replyToId?: string): Promise<string> {
  const params: Record<string, string> = {
    media_type: "TEXT",
    text: text.slice(0, 500),
    access_token: THREADS_ACCESS_TOKEN as string,
  };
  if (replyToId) params.reply_to_id = replyToId;

  // Langkah 1: Buat media container (TEXT)
  const createRes = await fetch(`${GRAPH_BASE}/${THREADS_USER_ID}/threads`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const createData = await createRes.json();
  if (!createRes.ok || !createData.id) {
    throw new Error(createData.error?.message || "Gagal buat container Threads.");
  }

  // Langkah 2: Publish container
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
}

// Retry function with exponential backoff
async function publishWithRetry(text: string, replyToId?: string, maxRetries = 3): Promise<string> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await publishOne(text, replyToId);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Don't retry on auth/permission errors
      if (lastError.message.includes("Invalid") ||
          lastError.message.includes("permission") ||
          lastError.message.includes("unauthorized") ||
          lastError.message.includes("access_token")) {
        throw lastError;
      }

      // If this was the last attempt, throw
      if (attempt === maxRetries) {
        throw lastError;
      }

      // Wait before retry with exponential backoff: 2s, 4s, 8s
      const waitTime = Math.pow(2, attempt + 1) * 1000;
      console.log(`Threads publish failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${waitTime}ms:`, lastError.message);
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
          "THREADS_ACCESS_TOKEN atau THREADS_USER_ID belum di-set. Buka SETUP_THREADS_API.txt.",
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

  const { threads, reply_cta } = body;
  if (!threads || !Array.isArray(threads) || threads.length === 0) {
    return NextResponse.json(
      { error: "NO_THREADS", message: "Tiada post untuk publish." },
      { status: 400 }
    );
  }

  const postIds: string[] = [];

  try {
    // Post satu-satu ikut turutan, setiap post reply kepada post sebelumnya
    // supaya jadi rantai dalam Threads.
    let lastPostId: string | undefined;

    for (let i = 0; i < threads.length; i++) {
      const t = threads[i];

      // Increased delay: 3 seconds between posts to respect rate limits
      if (lastPostId) {
        console.log(`Waiting 3s before posting thread ${i + 1}/${threads.length}...`);
        await new Promise((r) => setTimeout(r, 3000));
      }

      try {
        lastPostId = await publishWithRetry(t, lastPostId);
        postIds.push(lastPostId);
        console.log(`Successfully posted thread ${i + 1}/${threads.length}: ${lastPostId}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Gagal publish ke Threads.";
        console.error(`Failed to post thread ${i + 1}/${threads.length}:`, message);

        // If some posts already succeeded, return partial success
        if (postIds.length > 0) {
          return NextResponse.json(
            {
              error: "PARTIAL_FAIL",
              message: `${postIds.length} post berjaya, tapi gagal di post ${i + 1}: ${message}`,
              posted_count: postIds.length,
              post_ids: postIds,
            },
            { status: 502 }
          );
        }

        // If first post failed, throw
        throw err;
      }
    }

    // Reply CTA sebagai reply terakhir dalam rantai (kalau ada)
    if (reply_cta && reply_cta.trim()) {
      if (lastPostId) {
        console.log("Waiting 3s before posting reply CTA...");
        await new Promise((r) => setTimeout(r, 3000));
      }

      try {
        lastPostId = await publishWithRetry(reply_cta, lastPostId);
        postIds.push(lastPostId);
        console.log("Successfully posted reply CTA:", lastPostId);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Gagal publish reply CTA.";
        console.error("Failed to post reply CTA:", message);

        if (postIds.length > 0) {
          return NextResponse.json(
            {
              error: "PARTIAL_FAIL",
              message: `${postIds.length} post berjaya, tapi gagal post reply CTA: ${message}`,
              posted_count: postIds.length,
              post_ids: postIds,
            },
            { status: 502 }
          );
        }
        throw err;
      }
    }

    return NextResponse.json({
      success: true,
      posted_count: postIds.length,
      post_ids: postIds,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal publish ke Threads.";
    console.error("Threads chain publish failed:", err, "posted so far:", postIds);

    // Sebahagian mungkin dah tersenarai sebelum error — maklumkan.
    if (postIds.length > 0) {
      return NextResponse.json(
        {
          error: "PARTIAL_FAIL",
          message: `${postIds.length} post dah keluar, tapi gagal di post seterusnya: ${message}`,
          posted_count: postIds.length,
          post_ids: postIds,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ error: "PUBLISH_FAILED", message }, { status: 502 });
  }
}
