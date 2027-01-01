import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

type RSSItem = {
  title: string;
  link: string;
  description: string;
  content?: string;
  pubDate?: string;
};

type ProcessResult = {
  id: string;
  product_name: string;
  product_url: string;
  status: "pending" | "processing" | "completed" | "failed";
  posts?: string[];
  reply_cta?: string;
  media_caption?: string;
  error?: string;
  created_at: string;
  published_post_ids?: string[];
};

const TONES = [
  "Santai & Racun Member",
  "Profesional & Yakin",
  "Lawak & Santai",
  "Serius & Berinformasi",
];

const BLOCK_PHRASES = [
  "captcha",
  "verify you are human",
  "access denied",
  "blocked",
  "robot check",
  "checking your browser",
  "cf-browser-verification",
  "enable javascript",
];

// In-memory storage (use Redis/DB in production)
const pendingPosts: ProcessResult[] = [];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { rss_url, feed_id, tone = "Santai & Racun Member", language = "Bahasa Melayu", chain_count = 3 } = body;

    if (!rss_url) {
      return NextResponse.json({ error: "INVALID_URL", message: "RSS URL is required." }, { status: 400 });
    }

    // Fetch RSS
    const xmlRes = await fetch(rss_url);
    if (!xmlRes.ok) {
      return NextResponse.json({ error: "FETCH_FAILED", message: "Failed to fetch RSS feed." }, { status: 502 });
    }

    const xml = await xmlRes.text();
    const items = parseRss(xml);

    if (items.length === 0) {
      return NextResponse.json({ success: true, message: "No new items found in feed." });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const results: ProcessResult[] = [];

    // Process first 10 items (or all if less than 10)
    for (const item of items.slice(0, 10)) {
      const id = crypto.randomUUID();
      const result: ProcessResult = {
        id,
        product_name: item.title,
        product_url: item.link,
        status: "pending",
        created_at: new Date().toISOString(),
      };
      pendingPosts.push(result);
      results.push(result);
    }

    // Return pending items for the queue page
    return NextResponse.json({
      success: true,
      feed_id,
      items_found: items.length,
      pending_posts: results,
    });

  } catch (error: any) {
    console.error(error);
    return NextResponse.json({ error: "PROCESS_FAILED", message: error.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  // Get pending posts queue
  return NextResponse.json({
    success: true,
    pending_posts: pendingPosts.filter(p => p.status === "pending"),
    total_pending: pendingPosts.filter(p => p.status === "pending").length,
  });
}

export async function PUT(req: NextRequest) {
  // Mark post for processing or publish
  try {
    const body = await req.json();
    const { id, action = "process" } = body; // action: "process" or "publish"

    const index = pendingPosts.findIndex(p => p.id === id);
    if (index === -1) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Post not found." }, { status: 404 });
    }

    const post = pendingPosts[index];
    if (action === "process") {
      post.status = "processing";

      // Extract product info
      let productText = post.product_name;
      if (post.product_url) {
        try {
          const res = await fetch(`https://r.jina.ai/${encodeURIComponent(post.product_url)}`, {
            headers: { Accept: "text/plain" },
          });
          if (res.ok) {
            const text = await res.text();
            if (text.trim().length >= 100) {
              productText = text.trim().slice(0, 5000);
            }
          }
        } catch {}
      }

      // Generate posts
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const systemInstruction = `You are an expert affiliate copywriter for Malaysian audience on Threads.
Create natural, casual posts that feel like chatting with friends.
Do NOT appear as obvious ads.

WAJIB guna Bahasa Melayu Malaysia (peraturan sedia ada).

Bahasa Melayu Malaysia Sahaja: Gunakan bahasa pertuturan harian orang Malaysia yang natural. Boleh campur sedikit bahasa Inggeris harian.

Elak ayat klise AI. Mula langsung dengan situasi harian yang relatable.`;

      const userPrompt = `Product: ${productText}
Affiliate link: ${post.product_url}

Tone: Santai & Racun Member
Language: Bahasa Melayu
Chain length: 3 posts

Generate 3 connected Threads posts. Include reply_cta with affiliate link.`;

      try {
        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: userPrompt,
          config: {
            systemInstruction,
            temperature: 0.75,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                threads: { type: Type.ARRAY, items: { type: Type.STRING } },
                reply_cta: { type: Type.STRING },
              },
              required: ["threads"],
            },
          },
        });

        const parsed = JSON.parse(response.text ?? "{}");
        post.posts = parsed.threads || [];
        post.reply_cta = parsed.reply_cta || "";
        post.status = "completed";
      } catch (err: any) {
        post.error = err.message || "Generation failed";
        post.status = "failed";
      }
    } else if (action === "publish") {
      // Publish to Threads
      const threadsRes = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || ""}/api/threads/post-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threads: post.posts,
          reply_cta: post.reply_cta,
        }),
      });

      const data = await threadsRes.json();
      if (threadsRes.ok) {
        post.status = "completed";
        post.published_post_ids = data.post_ids;
      } else {
        post.error = data.message || "Publish failed";
      }
    }

    pendingPosts[index] = post;
    return NextResponse.json({ success: true, post });

  } catch (error: any) {
    return NextResponse.json({ error: "UPDATE_FAILED", message: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "MISSING_ID", message: "Post ID required." }, { status: 400 });
  }

  const index = pendingPosts.findIndex(p => p.id === id);
  if (index === -1) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  pendingPosts.splice(index, 1);
  return NextResponse.json({ success: true, message: "Post removed from queue." });
}

// Simple RSS parser
function parseRss(xml: string): RSSItem[] {
  const items: RSSItem[] = [];

  // Basic regex parsing (for production, use a proper XML parser)
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

  for (const itemXml of itemMatches) {
    const titleMatch = itemXml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = itemXml.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descMatch = itemXml.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const contentMatch = itemXml.match(/<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i);

    if (titleMatch) {
      items.push({
        title: titleMatch[1]?.replace(/<!\[CDATA\[/, "").replace("]]>", "")?.trim() || "",
        link: linkMatch?.[1]?.trim() || "",
        description: descMatch?.[1]?.replace(/<!\[CDATA\[/, "").replace("]]>", "")?.trim() || "",
        content: contentMatch?.[1]?.replace(/<!\[CDATA\[/, "").replace("]]>", "")?.trim(),
      });
    }
  }

  return items;
}