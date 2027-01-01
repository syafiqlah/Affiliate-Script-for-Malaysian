"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Copy, Check, Link as LinkIcon, PenLine, Loader2, Sparkles, Eye, EyeOff, Send, Rss, FileUp, Clock, Trash2, CheckSquare, Square, FileText, FileJson, Plus, X, AlertTriangle } from "lucide-react";
import ThemeToggle from "./theme-toggle";

const TONES = [
  "Santai & Racun Member",
  "Profesional & Yakin",
  "Lawak & Santai",
  "Serius & Berinformasi",
];

const LANGUAGES = ["Bahasa Melayu", "English", "Manglish"];

const CHAIN_OPTIONS = [2, 3, 5];

export default function Home() {
  const [mode, setMode] = useState<"url" | "manual">("url");
  const [url, setUrl] = useState("");
  const [manualText, setManualText] = useState("");
  const [tone, setTone] = useState(TONES[0]);
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [mediaCaption, setMediaCaption] = useState(false);
  const [audience, setAudience] = useState("");
  const [chainCount, setChainCount] = useState<number>(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ threads: string[]; reply_cta: string; media_caption: string } | null>(null);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [postAbortController, setPostAbortController] = useState<AbortController | null>(null);
  const [history, setHistory] = useState<{ id: string; ts: number; tone: string; language: string; product: string; result: { threads: string[]; reply_cta: string; media_caption: string } }[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [search, setSearch] = useState("");
  const [filterTone, setFilterTone] = useState("Semua");
  const [filterLang, setFilterLang] = useState("Semua");
  const [copied, setCopied] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ [key: string]: string }>({});
  const [selectedHistoryItems, setSelectedHistoryItems] = useState<Set<string>>(new Set());
  const [editingPost, setEditingPost] = useState<{ postIndex: number; text: string } | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [posting, setPosting] = useState<Record<string, "idle" | "loading" | "ok" | "error">>({});
  const [regenerating, setRegenerating] = useState<{ [key: string]: boolean }>({});
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("skim_history");
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("skim_history", JSON.stringify(history));
    } catch {}
  }, [history]);

  const handleGenerate = async () => {
    setError(null);
    setResult(null);
    setLoading(true);

    const controller = new AbortController();
    setAbortController(controller);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, url, manualText, tone, audience, chainCount, language, mediaCaption }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Gagal generate.");
        return;
      }
      const genResult = { threads: data.threads || [], reply_cta: data.reply_cta || "", media_caption: data.media_caption || "" };
      setResult(genResult);
      const product = mode === "url" ? (url || manualText) : manualText;
      setHistory((h) => [{ id: crypto.randomUUID(), ts: Date.now(), tone, language, product: product.slice(0, 80), result: genResult }, ...h].slice(0, 50));
    } catch (err: any) {
      if (err.name === "AbortError") {
        setError("Generate dibatalkan.");
      } else {
        setError("Gagal generate. Cuba lagi.");
      }
    } finally {
      setLoading(false);
      setAbortController(null);
    }
  };

  const stopGenerate = () => {
    if (abortController) {
      abortController.abort();
    }
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {}
  };

  const copyAll = async () => {
    if (!result) return;
    const text = result.threads.map((t, i) => `Post ${i + 1}:\n${t}`).join("\n\n") + (result.reply_cta ? `\n\nReply CTA:\n${result.reply_cta}` : "");
    await copy("all", text);
  };

  const regeneratePost = async (i: number) => {
    if (!result) return;
    const key = `post-${i}`;
    setRegenerating((r) => ({ ...r, [key]: true }));
    try {
      const res = await fetch("/api/regenerate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, url, manualText, tone, audience, language, position: i, total: result.threads.length, existing: result.threads }),
      });
      const data = await res.json();
      if (!res.ok || !data.text) return;
      setResult((r) => r ? { ...r, threads: r.threads.map((t, idx) => (idx === i ? data.text : t)) } : r);
    } catch {}
    finally {
      setRegenerating((r) => ({ ...r, [key]: false }));
    }
  };

  const saveEdit = (i: number) => {
    const key = `post-${i}`;
    if (editing[key] === undefined) return;
    setResult((r) => r ? { ...r, threads: r.threads.map((t, idx) => (idx === i ? editing[key] : t)) } : r);
    setEditing((e) => { const n = { ...e }; delete n[key]; return n; });
  };

  const postToThreads = async (key: string, text: string) => {
    const controller = new AbortController();
    setPostAbortController(controller);
    setPosting((p) => ({ ...p, [key]: "loading" }));
    try {
      const res = await fetch("/api/threads/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setPosting((p) => ({ ...p, [key]: "error" }));
        setError(data.message || "Gagal post ke Threads.");
        return;
      }
      setPosting((p) => ({ ...p, [key]: "ok" }));
      setTimeout(() => setPosting((p) => ({ ...p, [key]: "idle" })), 1500);
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setPosting((p) => ({ ...p, [key]: "error" }));
        setError("Gagal post ke Threads. Cuba lagi.");
      } else {
        setPosting((p) => ({ ...p, [key]: "idle" }));
      }
    } finally {
      setPostAbortController(null);
    }
  };

  const postAllToThreads = async () => {
    if (!result) return;
    const controller = new AbortController();
    setPostAbortController(controller);
    setPosting((p) => ({ ...p, all: "loading" }));
    try {
      const res = await fetch("/api/threads/post-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threads: result.threads, reply_cta: result.reply_cta }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        setPosting((p) => ({ ...p, all: "error" }));
        setError(data.message || "Gagal post semua ke Threads.");
        return;
      }
      setPosting((p) => ({ ...p, all: "ok" }));
      setTimeout(() => setPosting((p) => ({ ...p, all: "idle" })), 1500);
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setPosting((p) => ({ ...p, all: "error" }));
        setError("Gagal post semua ke Threads. Cuba lagi.");
      } else {
        setPosting((p) => ({ ...p, all: "idle" }));
      }
    } finally {
      setPostAbortController(null);
    }
  };

  const stopPost = () => {
    if (postAbortController) {
      postAbortController.abort();
    }
  };

  // Copy as Markdown
  const copyAsMarkdown = () => {
    if (!result) return;
    const md = [
      `# Generated Post`,
      url ? `\n**Affiliate Link:** ${url}\n` : "",
      "## Thread Chain",
      ...result.threads.map((t, i) => `### Post ${i + 1} (${t.length} chars)\n${t}`),
      result.reply_cta ? `\n## Reply CTA (${result.reply_cta.length} chars)\n${result.reply_cta}` : "",
      result.media_caption ? `\n## Media Caption (${result.media_caption.length} chars)\n${result.media_caption}` : "",
    ].join("\n\n");
    copy("markdown", md);
  };

  // Copy as JSON
  const copyAsJson = () => {
    if (!result) return;
    const json = JSON.stringify({
      mode,
      url,
      manualText,
      tone,
      language,
      chainCount,
      chain: result.threads,
      reply_cta: result.reply_cta,
      media_caption: result.media_caption,
    }, null, 2);
    copy("json", json);
  };

  // Duplicate post
  const duplicatePost = (index: number) => {
    if (!result) return;
    const newPost = result.threads[index];
    setResult(r => r ? { ...r, threads: [...r.threads.slice(0, index + 1), newPost, ...r.threads.slice(index + 1)] } : r);
  };

  // Bulk delete history
  const deleteSelectedHistory = () => {
    setHistory(prev => prev.filter(h => !selectedHistoryItems.has(h.id)));
    setSelectedHistoryItems(new Set());
  };

  const toggleHistoryItem = (id: string) => {
    const newSet = new Set(selectedHistoryItems);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedHistoryItems(newSet);
  };

  const toggleAllHistory = () => {
    const filtered = history.filter(h =>
      (filterTone === "Semua" || h.tone === filterTone) &&
      (filterLang === "Semua" || h.language === filterLang) &&
      (search === "" || h.product.toLowerCase().includes(search.toLowerCase()) || h.result.threads.join(" ").toLowerCase().includes(search.toLowerCase()))
    );
    if (selectedHistoryItems.size === filtered.length) {
      setSelectedHistoryItems(new Set());
    } else {
      setSelectedHistoryItems(new Set(filtered.map(h => h.id)));
    }
  };

  // Save edited post
  const saveEditPost = (index: number) => {
    if (!editingPost) return;
    setResult(r => r ? { ...r, threads: r.threads.map((t, i) => i === index ? editingPost.text : t) } : r);
    setEditingPost(null);
  };

  // Character count warning
  const getCharStatus = (text: string) => {
    if (text.length > 500) return "error";
    if (text.length > 450) return "warning";
    return "ok";
  };

  // Handle media file upload
  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setMediaFiles(prev => [...prev, ...files].slice(0, 10)); // Max 10 files
  };

  const removeMediaFile = (index: number) => {
    setMediaFiles(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <div className="mx-auto max-w-md px-5 py-6 sm:max-w-xl">
        <header className="mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-neutral-900" />
              <h1 className="text-xl font-semibold tracking-tight">Skim Cepat Kaya</h1>
            </div>
            <ThemeToggle />
          </div>
          <p className="mt-1 text-sm text-neutral-500">AI affiliate post generator untuk Threads. Buat rantai post santai & racun.</p>
        </header>

        <nav className="mb-4 flex gap-2">
          <Link
            href="/bulk-upload"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <FileUp className="h-4 w-4" />
            Bulk Upload
          </Link>
          <Link
            href="/rss-config"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <Rss className="h-4 w-4" />
            RSS Config
          </Link>
          <Link
            href="/pending"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <Clock className="h-4 w-4" />
            Pending
          </Link>
        </nav>

        <section className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
          <div className="mb-4 flex rounded-xl bg-neutral-100 p-1">
            <button
              onClick={() => setMode("url")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${mode === "url" ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"}`}
            >
              <LinkIcon className="h-4 w-4" /> URL Produk
            </button>
            <button
              onClick={() => setMode("manual")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${mode === "manual" ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"}`}
            >
              <PenLine className="h-4 w-4" /> Input Manual
            </button>
          </div>

          {mode === "url" ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-600">Link produk (Shopee/TikTok Shop)</label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://shopee.com.my/..."
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-400"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-600">Info tambahan (nama produk, harga, dll) — pilihan</label>
                <textarea
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  rows={3}
                  placeholder="Mini Turbo Fan, harga RM29, angin kuat"
                  className="w-full resize-none rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-400"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-600">Info produk</label>
              <textarea
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                rows={4}
                placeholder="Mini Turbo Fan, angin kuat macam hairdryer, bateri 8 jam, harga RM29"
                className="w-full resize-none rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-400"
              />
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-600">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-400"
              >
                {TONES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-600">Audience (pilihan)</label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="wanita bekerjaya"
                className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-400"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neutral-600">Bahasa</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-neutral-400"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs font-medium text-neutral-600">
                <input type="checkbox" checked={mediaCaption} onChange={(e) => setMediaCaption(e.target.checked)} />
                Generate caption media (gambar/video)
              </label>
            </div>
          </div>

          {/* Media File Upload */}
          <div className="mt-4 space-y-1.5">
            <label className="text-xs font-medium text-neutral-600">Media Files (gambar/video)</label>
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleMediaUpload}
              className="w-full text-sm text-neutral-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-neutral-100 file:text-neutral-700 hover:file:bg-neutral-200"
            />
            {mediaFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {mediaFiles.map((file, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                    <span className="truncate max-w-[150px]">{file.name}</span>
                    <button
                      onClick={() => removeMediaFile(i)}
                      className="text-neutral-500 hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 space-y-1.5">
            <label className="text-xs font-medium text-neutral-600">Panjang rantai Threads</label>
            <div className="flex gap-2">
              {CHAIN_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => setChainCount(n)}
                  className={`flex-1 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${chainCount === n ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"}`}
                >
                  {n} post
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              onClick={loading ? stopGenerate : handleGenerate}
              disabled={loading && !abortController}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white transition-colors disabled:opacity-60 ${loading ? "bg-red-600 hover:bg-red-700" : "bg-neutral-900 hover:bg-neutral-800"}`}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? "Stop Generate" : "Generate Post"}
            </button>
          </div>

          {error && (
            <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          )}
        </section>

        {result && (
          <section className="mt-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">Rantai Threads ({result.threads.length} post)</span>
              <div className="flex flex-wrap items-center gap-1">
                {(posting.all as string) === "loading" ? (
                  <button
                    onClick={stopPost}
                    className="flex items-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Stop Post
                  </button>
                ) : (
                  <button
                    onClick={postAllToThreads}
                    disabled={posting.all === "loading"}
                    className="flex items-center gap-1 rounded-xl border border-neutral-900 px-3 py-2 text-sm font-medium transition-colors hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-100 dark:text-white"
                  >
                    {posting.all === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    {posting.all === "loading" ? "Post Semua..." : "Post Semua ke Threads"}
                  </button>
                )}
                <button
                  onClick={() => setShowPreview((v) => !v)}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                >
                  {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPreview ? "Tampik Preview" : "Preview Threads"}
                </button>
                <button
                  onClick={copyAll}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                >
                  {copied === "all" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === "all" ? "Copied" : "Copy Semua"}
                </button>
                <button
                  onClick={copyAsMarkdown}
                  className="flex items-center gap-1 rounded-lg border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
                >
                  <FileText className="h-3.5 w-3.5" />
                  MD
                </button>
                <button
                  onClick={copyAsJson}
                  className="flex items-center gap-1 rounded-lg border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  JSON
                </button>
              </div>
            </div>

            {showPreview && (
              <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
                <p className="mb-3 text-xs font-medium text-neutral-500">Preview Threads</p>
                <div className="space-y-3">
                  {result.threads.map((t, i) => (
                    <div key={i} className="flex gap-2.5">
                      <div className="flex flex-col items-center">
                        <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-br from-pink-500 to-purple-600" />
                        {i < result.threads.length - 1 && <div className="mt-1 w-px flex-1 bg-neutral-200 dark:bg-neutral-700" />}
                      </div>
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">username</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">{t}</p>
                        <p className="mt-1 text-[11px] text-neutral-400">{t.length} aksara</p>
                      </div>
                    </div>
                  ))}
                  {result.reply_cta && (
                    <div className="flex gap-2.5">
                      <div className="flex flex-col items-center">
                        <div className="h-8 w-8 shrink-0 rounded-full bg-neutral-200 dark:bg-neutral-700" />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">username</p>
                        <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">{result.reply_cta}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {result.threads.map((t, i) => {
              const charStatus = getCharStatus(t);
              const isEditing = editingPost?.postIndex === i;
              return (
                <div key={i} className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-500">
                      Post {i + 1}
                      <span className={`text-neutral-400 ${charStatus === "error" ? "text-red-500" : charStatus === "warning" ? "text-yellow-500" : ""}`}>
                        ({t.length} chars)
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      {isEditing ? (
                        <>
                          <button
                            onClick={() => saveEditPost(i)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-green-600 hover:bg-green-50"
                          >
                            <Check className="h-3.5 w-3.5" /> Save
                          </button>
                          <button
                            onClick={() => setEditingPost(null)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                          >
                            <X className="h-3.5 w-3.5" /> Cancel
                          </button>
                        </>
                      ) : (posting[`post-${i}`] as string) === "loading" ? (
                        <button
                          onClick={stopPost}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                        >
                          <X className="h-3.5 w-3.5" /> Stop
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => postToThreads(`post-${i}`, t)}
                            disabled={posting[`post-${i}`] === "loading"}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 disabled:opacity-60"
                          >
                            {(posting[`post-${i}`] as string) === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : posting[`post-${i}`] === "ok" ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                            {(posting[`post-${i}`] as string) === "loading" ? "Posting..." : posting[`post-${i}`] === "ok" ? "Posted" : "Post"}
                          </button>
                          <button
                            onClick={() => copy(`post-${i}`, t)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            {copied === `post-${i}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            {copied === `post-${i}` ? "Copied" : "Copy"}
                          </button>
                          <button
                            onClick={() => duplicatePost(i)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Dup
                          </button>
                          <button
                            onClick={() => setEditingPost({ postIndex: i, text: t })}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {isEditing ? (
                    <textarea
                      value={editingPost.text}
                      onChange={(e) => setEditingPost({ ...editingPost!, text: e.target.value })}
                      className={`w-full min-h-[100px] rounded-xl border px-3 py-2 text-sm outline-none focus:border-neutral-400 ${
                        charStatus === "error" ? "border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-900/20" :
                        charStatus === "warning" ? "border-yellow-300 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-900/20" :
                        "border-neutral-200 dark:border-neutral-700"
                      }`}
                      placeholder="Edit post..."
                    />
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">{t}</p>
                  )}
                </div>
              );
            })}

            {result.reply_cta && (
              <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-500">Reply CTA (komen) <span className="text-neutral-400">({result.reply_cta.length} aksara)</span></span>
                  {(posting["cta"] as string) === "loading" ? (
                    <button
                      onClick={stopPost}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                    >
                      <X className="h-3.5 w-3.5" /> Stop
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => postToThreads("cta", result.reply_cta)}
                        disabled={posting["cta"] === "loading"}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 disabled:opacity-60"
                      >
                        {(posting["cta"] as string) === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : posting["cta"] === "ok" ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                        {(posting["cta"] as string) === "loading" ? "Posting..." : posting["cta"] === "ok" ? "Posted" : "Post ke Threads"}
                      </button>
                      <button
                        onClick={() => copy("cta", result.reply_cta)}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                      >
                        {copied === "cta" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied === "cta" ? "Copied" : "Copy"}
                      </button>
                    </>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-900">{result.reply_cta}</p>
              </div>
            )}

            {result.media_caption && (
              <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-500">Caption Media (gambar/video) <span className="text-neutral-400">({result.media_caption.length} aksara)</span></span>
                  {(posting["media"] as string) === "loading" ? (
                    <button
                      onClick={stopPost}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                    >
                      <X className="h-3.5 w-3.5" /> Stop
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => postToThreads("media", result.media_caption)}
                        disabled={posting["media"] === "loading"}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 disabled:opacity-60"
                      >
                        {(posting["media"] as string) === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : posting["media"] === "ok" ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                        {(posting["media"] as string) === "loading" ? "Posting..." : posting["media"] === "ok" ? "Posted" : "Post ke Threads"}
                      </button>
                      <button
                        onClick={() => copy("media", result.media_caption)}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                      >
                        {copied === "media" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied === "media" ? "Copied" : "Copy"}
                      </button>
                    </>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">{result.media_caption}</p>
              </div>
            )}
          </section>
        )}

        <section className="mt-5">
          <button onClick={() => setShowHistory((v) => !v)} className="text-xs font-medium text-neutral-600 hover:underline">
            {showHistory ? "Tutup" : "Sejarah Post"} ({history.length})
          </button>
          {showHistory && (
            <div className="mt-2 space-y-2">
              <div className="flex gap-2">
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari..." className="flex-1 rounded-xl border border-neutral-200 px-3 py-2 text-sm" />
                <select value={filterTone} onChange={(e) => setFilterTone(e.target.value)} className="rounded-xl border border-neutral-200 px-2 py-2 text-sm">
                  <option>Semua</option>
                  {TONES.map((t) => <option key={t}>{t}</option>)}
                </select>
                <select value={filterLang} onChange={(e) => setFilterLang(e.target.value)} className="rounded-xl border border-neutral-200 px-2 py-2 text-sm">
                  <option>Semua</option>
                  {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs text-neutral-500">
                  {history.filter((h) => (filterTone === "Semua" || h.tone === filterTone) && (filterLang === "Semua" || h.language === filterLang) && (search === "" || h.product.toLowerCase().includes(search.toLowerCase()) || h.result.threads.join(" ").toLowerCase().includes(search.toLowerCase()))).length} items
                </span>
                {selectedHistoryItems.size > 0 && (
                  <button
                    onClick={deleteSelectedHistory}
                    className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Selected ({selectedHistoryItems.size})
                  </button>
                )}
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-sm text-neutral-600 mb-3">
                <input
                  type="checkbox"
                  checked={selectedHistoryItems.size === history.filter((h) => (filterTone === "Semua" || h.tone === filterTone) && (filterLang === "Semua" || h.language === filterLang) && (search === "" || h.product.toLowerCase().includes(search.toLowerCase()) || h.result.threads.join(" ").toLowerCase().includes(search.toLowerCase()))).length}
                  onChange={toggleAllHistory}
                  className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-500"
                />
                Select All
              </label>
              {history
                .filter((h) => (filterTone === "Semua" || h.tone === filterTone) && (filterLang === "Semua" || h.language === filterLang) && (search === "" || h.product.toLowerCase().includes(search.toLowerCase()) || h.result.threads.join(" ").toLowerCase().includes(search.toLowerCase())))
                .map((h) => (
                  <div key={h.id} className="rounded-xl border border-neutral-200 bg-white p-3 text-sm dark:border-neutral-700 dark:bg-neutral-900">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedHistoryItems.has(h.id)}
                        onChange={() => toggleHistoryItem(h.id)}
                        className="mt-1 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-500"
                      />
                      <div className="flex-1">
                        <div className="mb-1 flex items-center justify-between text-xs text-neutral-500">
                          <span>{new Date(h.ts).toLocaleString()} · {h.tone} · {h.language}</span>
                        </div>
                        <p className="text-neutral-700 dark:text-neutral-300">{h.product}</p>
                        <button onClick={() => setResult(h.result)} className="mt-1 text-xs text-blue-600 hover:underline">Load into results</button>
                      </div>
                    </label>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}