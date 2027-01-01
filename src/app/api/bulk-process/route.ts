import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

type CSVRow = {
  product_name: string;
  product_url?: string;
  tone: string;
  language: "Bahasa Melayu" | "English" | "Manglish";
  content?: string;
  hashtag?: string;
  media_caption?: boolean;
};

type BulkRequest = {
  rows: CSVRow[];
  chainCount?: number;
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

export async function POST(req: NextRequest) {
  try {
    const body: BulkRequest = await req.json();
    const chainCount = body.chainCount || 3;

    if (!body.rows || !Array.isArray(body.rows) || body.rows.length === 0) {
      return NextResponse.json({ error: "INVALID_DATA", message: "CSV rows are required." }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const results: Array<{ success: boolean; product?: string; error?: string; posts?: string[]; reply_cta?: string; media_caption?: string }> = [];

    // Process each row
    for (const row of body.rows) {
      if (!row.product_name) continue;

      try {
        const result = await generatePost({
          productText: row.content || row.product_name,
          url: row.product_url,
          tone: row.tone || "Santai & Racun Member",
          language: row.language || "Bahasa Melayu",
          wantMedia: row.media_caption || false,
          chainCount,
          ai,
        });

        results.push({
          success: true,
          product: row.product_name,
          posts: result.threads,
          reply_cta: result.reply_cta,
          media_caption: result.media_caption,
        });
      } catch (err: any) {
        results.push({
          success: false,
          product: row.product_name,
          error: err.message || "Generation failed",
        });
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (error: any) {
    console.error(error);
    return NextResponse.json({ error: "PROCESS_FAILED", message: error.message }, { status: 500 });
  }
}

async function generatePost(params: {
  productText: string;
  url?: string | undefined;
  tone: string;
  language: string;
  wantMedia: boolean;
  chainCount: number;
  ai: GoogleGenAI;
}): Promise<{ threads: string[]; reply_cta: string; media_caption: string }> {
  const lang = ["Bahasa Melayu", "English", "Manglish"].includes(params.language ?? "") ? params.language : "Bahasa Melayu";

  const langRule = lang === "Bahasa Melayu"
    ? "WAJIB guna Bahasa Melayu Malaysia."
    : lang === "English"
    ? "WAJIB guna English yang natural dan santai."
    : "WAJIB guna Manglish.";

  const systemInstruction = `You are an expert affiliate copywriter for Malaysian audience on Threads.
Create natural, casual posts that feel like chatting with friends.
Do NOT appear as obvious ads.

${langRule}

For Bahasa Melayu: Use Malaysian colloquial language (korang, aku, confirm, gila, etc).
Avoid Indonesian and Indonesian-influenced words (bisa, banget, yuk, gimana).

Write in conversational style like you're posting to your personal Threads.` +
    (params.wantMedia ? `\n\nAlso generate a short media caption for image/video (1-2 lines, can include 1 emoji max, max 1 hashtag).` : "");

  const linkLine = params.url ? `\nAffiliate link: ${params.url}` : "";
  const userPrompt = `Product info:${linkLine}

Tone: ${params.tone}
Language: ${lang}
Chain length: ${params.chainCount} posts

Generate ${params.chainCount} connected Threads posts. First post hooks, middle posts continue the story, last post has CTA. Include reply_cta with affiliate link.`;

  const response = await params.ai.models.generateContent({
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
          media_caption: { type: Type.STRING },
        },
        required: ["threads"],
      },
    },
  });

  const text = response.text ?? "";
  let parsed: { threads?: string[]; reply_cta?: string; media_caption?: string } = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { threads: [text] };
  }

  return {
    threads: parsed.threads || [],
    reply_cta: parsed.reply_cta || "",
    media_caption: params.wantMedia ? (parsed.media_caption || "") : "",
  };
}