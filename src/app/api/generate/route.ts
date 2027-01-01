import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";

type RequestBody = {
  mode: "url" | "manual";
  url?: string;
  manualText?: string;
  tone: string;
  audience?: string;
  chainCount?: number;
  language?: string;
  mediaCaption?: boolean;
};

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

export async function POST(req: Request) {
  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_BODY", message: "Bad request." }, { status: 400 });
  }

  const { mode, url, manualText, tone, audience, chainCount, language, mediaCaption } = body;
  const wantMedia = mediaCaption === true;
  const count = [2, 3, 5].includes(chainCount ?? 0) ? (chainCount as number) : 1;
  const lang = ["Bahasa Melayu", "English", "Manglish"].includes(language ?? "") ? (language as string) : "Bahasa Melayu";

  let productText = "";

  if (mode === "url") {
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "INVALID_URL", message: "URL diperlukan." }, { status: 400 });
    }
    try {
      new URL(url);
    } catch {
      return NextResponse.json({ error: "INVALID_URL", message: "URL tak sah." }, { status: 400 });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(`https://r.jina.ai/${encodeURIComponent(url)}`, {
        signal: controller.signal,
        headers: { Accept: "text/plain" },
      });
      if (!res.ok) throw new Error("fetch failed");
      const text = await res.text();
      const lower = text.toLowerCase();
      const blocked =
        text.trim().length < 100 ||
        BLOCK_PHRASES.some((p) => lower.includes(p));
      if (blocked) {
        if (manualText && manualText.trim().length >= 3) {
          productText = manualText.trim();
        } else {
          return NextResponse.json(
            { error: "SCRAPE_BLOCKED", message: "Link ni ketat sikit nak tarik data automatik. Sila isi info tambahan kat bawah link." },
            { status: 422 }
          );
        }
      } else {
        productText = text.trim().slice(0, 6000);
        if (manualText && manualText.trim().length >= 3) {
          productText = `${productText}\n\nInfo tambahan: ${manualText.trim()}`;
        }
      }
    } catch {
      if (manualText && manualText.trim().length >= 3) {
        productText = manualText.trim();
      } else {
        return NextResponse.json(
          { error: "SCRAPE_BLOCKED", message: "Link ni ketat sikit nak tarik data automatik. Sila isi info tambahan kat bawah link." },
          { status: 422 }
        );
      }
    } finally {
      clearTimeout(timeout);
    }
  } else {
    productText = (manualText ?? "").trim();
  }

  if (!productText) {
    return NextResponse.json({ error: "NO_PRODUCT", message: "Maklumat produk diperlukan." }, { status: 400 });
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const langRule = lang === "Bahasa Melayu"
    ? "WAJIB guna Bahasa Melayu Malaysia (peraturan sedia ada)."
    : lang === "English"
    ? "WAJIB guna English yang natural dan santai. Jangan guna Bahasa Melayu/Indonesia."
    : "WAJIB guna Manglish — campur Bahasa Melayu dan English macam orang Malaysia sembang harian.";

  const systemInstruction = `Kau adalah pakar copywriting affiliate dan content creator terkenal di Malaysia yang mahir dengan algoritma platform Threads. Tugas kau adalah menukarkan maklumat produk mentah menjadi post Threads yang santai, natural, dan buat orang rasa nak komen atau klik link tanpa nampak macam iklan terdesak (soft-sell).

BAHASA: ${langRule}

PERATURAN BAHASA & GAYA (WAJIB PATUH):
1. Bahasa Melayu Malaysia Sahaja: Gunakan bahasa pertuturan harian orang Malaysia yang natural (contoh: korang, aku, memang ngam, berbaloi gila, sumpah tak menyesal, racun, link kat bawah). Boleh campur sedikit bahasa Inggeris harian yang biasa orang Malaysia guna (contoh: worth it, game changer, confirm, smooth, compact).
2. HARAM GUNA BAHASA INDONESIA & BAHASA BUKU: Jangan sesekali guna perkataan Indonesia (seperti kalian, bisa, banget, yuk, ngak, gimana, cobain, recommended banget) atau bahasa baku skema macam karangan sekolah (oleh hal yang demikian, marilah kita, sangatlah berbaloi).
3. Elak Ayat Klise AI: Jangan mula dengan ayat macam "Adakah anda sedang mencari..." atau "Memperkenalkan produk terbaharu...". Terus masuk ke situasi harian yang relatable.

STRUKTUR OUTPUT:
- threads: Array rantai post Threads. Setiap elemen gaya santai, pendek (2-4 ayat, bawah 400 aksara), macam tengah sembang atau luah perasaan jujur dekat kawan di Threads. Post pertama hook/curiosity, post seterusnya sambung cerita/benefit, post akhir CTA. Jangan letak hashtag langsung (atau maksimum 1 sahaja).
- reply_cta: Satu ayat pendek dan natural untuk diletakkan di bahagian komen/reply bagi memancing orang tekan link affiliate. WAJIB sertakan link affiliate yang diberi dalam ayat ni (contoh: "Siapa nak tengok warna atau detail, aku letak link kat sini ya").
${wantMedia ? "- media_caption: Satu caption ringkas untuk gambar/video produk (boleh letak kat post media). Gaya santai, 1-2 ayat, boleh sertakan emoji sikit, maksimum 1 hashtag. Sesuai untuk attach gambar/video produk kat Threads." : ""}

Jika maklumat produk terlalu ringkas, kembangkan manfaatnya secara logik tanpa mereka-reka spesifikasi palsu (seperti nombor kelulusan KKM atau jaminan palsu).

CONTOH GAYA PENULISAN:
Input Produk: Mini Turbo Fan, angin kuat macam hairdryer, bateri tahan 8 jam, kecil muat masuk poket, harga RM29.
Tone: Santai & Racun Member
Output threads_post: "Jujur cakap, cuaca panas sekarang ni memang tak boleh bawa bincang. Nasib baik member racun kipas mini turbo ni, kecik je tapi angin dia kuat macam hairdryer. Letak dalam beg pun tak makan ruang langsung."
Output reply_cta: "Harga tak sampai RM30 pun, yang nak check stok boleh tengok kat sini 👇"`;

  const linkLine = mode === "url" && url ? `\nLink affiliate: ${url}` : "";
  const langInstruction = lang === "Bahasa Melayu"
    ? "Guna Bahasa Melayu Malaysia (seperti dalam peraturan sedia ada)."
    : lang === "English"
    ? "Write in natural, conversational English (casual, friendly, not overly formal). Avoid Malay/Indonesian words."
    : "Write in Manglish — campur Bahasa Melayu dan English macam orang Malaysia sembang harian (contoh: 'this one confirm worth it', 'memang best gila', 'grab fast').";
  const userPrompt = `Maklumat produk:\n${productText}${linkLine}\n\nTone: ${tone}\nSasaran audience: ${audience || "umum"}\nBahasa: ${lang}. ${langInstruction}\n\nHasilkan rantai Threads sebanyak ${count} post yang berkaitan (post 1 hook, post seterusnya sambung cerita/benefit, akhir CTA). reply_cta MESTI sertakan link affiliate${url ? ` (${url})` : ""} supaya orang boleh klik. Kembalikan dalam field "threads" (array ${count} string).`;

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

    return NextResponse.json({
      threads: Array.isArray(parsed.threads) ? parsed.threads : [],
      reply_cta: parsed.reply_cta ?? "",
      media_caption: wantMedia ? (parsed.media_caption ?? "") : "",
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "GENERATION_FAILED", message: "Gagal generate. Cuba lagi." }, { status: 500 });
  }
}