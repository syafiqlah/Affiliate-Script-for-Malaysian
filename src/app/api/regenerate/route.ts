import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";

type RequestBody = {
  mode: "url" | "manual";
  url?: string;
  manualText?: string;
  tone: string;
  audience?: string;
  language?: string;
  position: number;
  total: number;
  existing: string[];
};

export async function POST(req: Request) {
  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  const { mode, url, manualText, tone, audience, language, position, total, existing } = body;
  const lang = ["Bahasa Melayu", "English", "Manglish"].includes(language ?? "") ? language : "Bahasa Melayu";

  let productText = (manualText ?? "").trim();
  if (mode === "url" && url) {
    try {
      const res = await fetch(`https://r.jina.ai/${encodeURIComponent(url)}`, { headers: { Accept: "text/plain" } });
      if (res.ok) {
        const t = await res.text();
        if (t.trim().length >= 100) productText = t.trim().slice(0, 6000);
      }
    } catch {}
  }
  if (manualText && manualText.trim().length >= 3) {
    productText = productText ? `${productText}\n\nInfo tambahan: ${manualText.trim()}` : manualText.trim();
  }
  if (!productText) return NextResponse.json({ error: "NO_PRODUCT" }, { status: 400 });

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Maklumat produk:\n${productText}\n\nTone: ${tone}\nAudience: ${audience || "umum"}\nBahasa: ${lang}\n\nIni adalah rantai Threads ${total} post. Post sedia ada:\n${existing.map((t, i) => `Post ${i + 1}: ${t}`).join("\n")}\n\nRegenerate HANYA Post ${position + 1} (ganti dengan versi baru yang lebih baik, konsisten dengan konteks). Kembalikan field "text" sahaja.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
      config: {
        temperature: 0.8,
        responseMimeType: "application/json",
        responseSchema: { type: Type.OBJECT, properties: { text: { type: Type.STRING } }, required: ["text"] },
      },
    });
    const parsed = JSON.parse(response.text ?? "{}");
    return NextResponse.json({ text: parsed.text ?? "" });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "FAILED" }, { status: 500 });
  }
}