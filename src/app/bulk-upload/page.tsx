"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { FileUp, AlertCircle, CheckCircle, Loader2, Download, RefreshCw, Sparkles, Copy, Check, Send, Clock, X, CheckSquare, Square, Trash2, FileText, FileJson, Copy as CopyIcon, AlertTriangle, Plus } from "lucide-react";

type CSVRow = {
  product_name: string;
  product_url?: string;
  tone: string;
  language: "Bahasa Melayu" | "English" | "Manglish";
  content?: string;
  hashtag?: string;
  media_caption?: boolean;
};

type GeneratedPost = {
  product_name: string;
  product_url?: string;
  posts: string[];
  reply_cta: string;
  media_caption?: string;
};

type BulkResult = {
  success: boolean;
  results: Array<{
    success: boolean;
    product?: string;
    error?: string;
    posts?: string[];
    reply_cta?: string;
    media_caption?: string;
  }>;
};

const TONES = [
  "Santai & Racun Member",
  "Profesional & Yakin",
  "Lawak & Santai",
  "Serius & Berinformasi",
];

const LANGUAGES = ["Bahasa Melayu", "English", "Manglish"] as const;

const CHAIN_OPTIONS = [2, 3, 5];


const DELAY_OPTIONS = [
  { value: 30, label: "30 seconds" },
  { value: 60, label: "1 minute" },
  { value: 180, label: "3 minutes" },
  { value: 300, label: "5 minutes" },
];

export default function BulkUploadPage() {
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<BulkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [csvRows, setCsvRows] = useState<CSVRow[]>([]);
  const [selectedTone, setSelectedTone] = useState("Santai & Racun Member");
  const [selectedLang, setSelectedLang] = useState("Bahasa Melayu" as const);
  const [selectedChainCount, setSelectedChainCount] = useState<number>(3);
  const [selectedDelay, setSelectedDelay] = useState<number>(60); // default 1 minute
  const [history, setHistory] = useState<{ id: string; ts: number; tone: string; language: string; product: string; result: { threads: string[]; reply_cta: string; media_caption: string } }[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // Track generated posts for individual copy/post actions
  const [generatedPosts, setGeneratedPosts] = useState<GeneratedPost[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [posting, setPosting] = useState<Record<string, "idle" | "loading" | "ok" | "error">>({});
  const [postingProgress, setPostingProgress] = useState<{ current: number; total: number; product: string } | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [editingPost, setEditingPost] = useState<{ productIndex: number; postIndex: number; text: string } | null>(null);
  const [selectedHistoryItems, setSelectedHistoryItems] = useState<Set<string>>(new Set());
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [postAbortController, setPostAbortController] = useState<AbortController | null>(null);

  // Load history from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("skim_history");
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("skim_history", JSON.stringify(history));
    } catch {}
  }, [history]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    setResults(null);

    try {
      const text = await file.text();
      const lines = text.trim().split("\n").filter(l => l.trim());

      if (lines.length < 2) {
        setError("CSV must have header and at least one data row.");
        return;
      }

      // Parse CSV
      const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
      const rows: CSVRow[] = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",");
        const row: Partial<CSVRow> = {};
        headers.forEach((header, idx) => {
          const value = values[idx]?.trim() || "";
          if (header === "product_name") row.product_name = value;
          else if (header === "product_url") row.product_url = value || undefined;
          else if (header === "tone") row.tone = value;
          else if (header === "language") row.language = value as any;
          else if (header === "content") row.content = value || undefined;
          else if (header === "hashtag") row.hashtag = value || undefined;
          else if (header === "media_caption") row.media_caption = value === "true";
        });
        if (row.product_name) {
          rows.push({
            product_name: row.product_name,
            product_url: row.product_url,
            tone: row.tone || selectedTone,
            language: row.language || selectedLang,
            content: row.content,
            hashtag: row.hashtag,
            media_caption: row.media_caption,
          });
        }
      }

      setCsvRows(rows);
    } catch (err: any) {
      setError(err.message || "Failed to parse CSV.");
    } finally {
      setUploading(false);
    }
  };

  const handleProcess = async () => {
    const selectedCsvRows = getSelectedRows();
    if (selectedCsvRows.length === 0) return;

    setUploading(true);
    setError(null);
    setResults(null);

    const controller = new AbortController();
    setAbortController(controller);

    try {
      // Update selected rows with selected chain count and media files
      const rowsWithChainCount = selectedCsvRows.map(r => ({ ...r, chainCount: selectedChainCount, mediaFiles: mediaFiles.map(f => f.name) }));

      const res = await fetch("/api/bulk-process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: rowsWithChainCount, chainCount: selectedChainCount, mediaFiles: mediaFiles.map(f => f.name) }),
        signal: controller.signal,
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.message || "Processing failed.");
        return;
      }

      // Transform results to GeneratedPost format
      const generated: GeneratedPost[] = data.results
        .filter((r: any) => r.success && r.posts && r.posts.length > 0)
        .map((r: any) => ({
          product_name: r.product,
          product_url: csvRows.find(c => c.product_name === r.product)?.product_url,
          posts: r.posts,
          reply_cta: r.reply_cta,
          media_caption: r.media_caption,
        }));

      setGeneratedPosts(generated);
      setResults(data);

      // Save to history
      const successfulResults = data.results.filter((r: any) => r.success && r.posts);
      successfulResults.forEach((r: any) => {
        const historyEntry = {
          id: crypto.randomUUID(),
          ts: Date.now(),
          tone: selectedTone,
          language: selectedLang,
          product: r.product || "",
          result: {
            threads: r.posts,
            reply_cta: r.reply_cta || "",
            media_caption: r.media_caption || "",
          },
        };
        setHistory(h => [historyEntry, ...h].slice(0, 50));
      });

    } catch (err: any) {
      if (err.name === "AbortError") {
        setError("Generate dibatalkan.");
      } else {
        setError(err.message || "Something went wrong.");
      }
    } finally {
      setUploading(false);
      setAbortController(null);
    }
  };

  const stopGenerate = () => {
    if (abortController) {
      abortController.abort();
    }
  };

  // Post all products to Threads with configurable delay
  const postAllProductsToThreads = async () => {
    if (generatedPosts.length === 0) return;

    setPostingProgress({ current: 0, total: generatedPosts.length, product: generatedPosts[0].product_name });

    const controller = new AbortController();
    setPostAbortController(controller);

    try {
      for (let gi = 0; gi < generatedPosts.length; gi++) {
        const generated = generatedPosts[gi];

        // Update progress
        setPostingProgress({
          current: gi + 1,
          total: generatedPosts.length,
          product: generated.product_name
        });

        const key = `all-${generated.product_name}`;
        setPosting((p) => ({ ...p, [key]: "loading" }));

        try {
          const res = await fetch("/api/threads/post-all", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              threads: generated.posts,
              reply_cta: generated.reply_cta
            }),
            signal: controller.signal,
          });
          const data = await res.json();

          if (!res.ok) {
            setPosting((p) => ({ ...p, [key]: "error" }));
            continue;
          }

          setPosting((p) => ({ ...p, [key]: "ok" }));

          // Wait for selected delay before next product (except last one)
          if (gi < generatedPosts.length - 1) {
            await new Promise(r => setTimeout(r, selectedDelay * 1000));
          }

          setTimeout(() => setPosting((p) => ({ ...p, [key]: "idle" })), 1500);
        } catch (err: any) {
          if (err.name === "AbortError") {
            setPosting((p) => ({ ...p, [key]: "idle" }));
            break;
          }
          setPosting((p) => ({ ...p, [key]: "error" }));
        }
      }
    } finally {
      setPostingProgress(null);
      setPostAbortController(null);
    }
  };

  const stopPost = () => {
    if (postAbortController) {
      postAbortController.abort();
    }
  };

  const downloadResults = () => {
    if (!results) return;
    const csv = "product,posts,reply_cta\n" +
      results.results.map(r => `"${r.product || ""}","${r.posts?.join("|") || ""}","${r.reply_cta || ""}"`).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bulk-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    setCsvRows([]);
    setResults(null);
    setGeneratedPosts([]);
    setError(null);
    setSelectedTone("Santai & Racun Member");
    setSelectedLang("Bahasa Melayu");
    setSelectedChainCount(3);
    setSelectedDelay(60);
    setCopied(null);
    setPosting({});
    setPostingProgress(null);
    setSelectedRows(new Set());
    setMediaFiles([]);
  };

  const toggleRow = (index: number) => {
    const newSelected = new Set(selectedRows);
    if (newSelected.has(index)) {
      newSelected.delete(index);
    } else {
      newSelected.add(index);
    }
    setSelectedRows(newSelected);
  };

  const toggleAllRows = () => {
    if (selectedRows.size === csvRows.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(csvRows.map((_, i) => i)));
    }
  };

  const getSelectedRows = () => {
    return csvRows.filter((_, i) => selectedRows.has(i));
  };

  // Copy as Markdown
  const copyAsMarkdown = (generated: GeneratedPost) => {
    const md = [
      `# ${generated.product_name}`,
      generated.product_url ? `\n**Affiliate Link:** ${generated.product_url}\n` : "",
      "## Thread Chain",
      ...generated.posts.map((t, i) => `### Post ${i + 1} (${t.length} chars)\n${t}`),
      generated.reply_cta ? `\n## Reply CTA (${generated.reply_cta.length} chars)\n${generated.reply_cta}` : "",
      generated.media_caption ? `\n## Media Caption (${generated.media_caption.length} chars)\n${generated.media_caption}` : "",
    ].join("\n\n");
    copy(`md-${generated.product_name}`, md);
  };

  // Copy as JSON
  const copyAsJson = (generated: GeneratedPost) => {
    const json = JSON.stringify({
      product_name: generated.product_name,
      product_url: generated.product_url,
      chain: generated.posts,
      reply_cta: generated.reply_cta,
      media_caption: generated.media_caption,
    }, null, 2);
    copy(`json-${generated.product_name}`, json);
  };

  // Duplicate post
  const duplicatePost = (productIndex: number, postIndex: number) => {
    const generated = generatedPosts[productIndex];
    const newPost = generated.posts[postIndex];
    setGeneratedPosts(prev => prev.map((g, gi) => {
      if (gi === productIndex) {
        return { ...g, posts: [...g.posts.slice(0, postIndex + 1), newPost, ...g.posts.slice(postIndex + 1)] };
      }
      return g;
    }));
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
    if (selectedHistoryItems.size === history.length) {
      setSelectedHistoryItems(new Set());
    } else {
      setSelectedHistoryItems(new Set(history.map(h => h.id)));
    }
  };

  // Save edited post
  const saveEdit = (productIndex: number, postIndex: number) => {
    if (!editingPost) return;
    setGeneratedPosts(prev => prev.map((g, gi) => {
      if (gi === productIndex) {
        const newPosts = [...g.posts];
        newPosts[postIndex] = editingPost.text;
        return { ...g, posts: newPosts };
      }
      return g;
    }));
    setEditingPost(null);
  };

  // Character count warning
  const getCharStatus = (text: string) => {
    if (text.length > 500) return "error";
    if (text.length > 450) return "warning";
    return "ok";
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {}
  };

  const copyAll = async (generated: GeneratedPost) => {
    const text = generated.posts.map((t, i) => `Post ${i + 1}:\n${t}`).join("\n\n") + (generated.reply_cta ? `\n\nReply CTA:\n${generated.reply_cta}` : "");
    await copy(`all-${generated.product_name}`, text);
  };

  const postToThreads = async (key: string, text: string, productUrl?: string) => {
    setPosting((p) => ({ ...p, [key]: "loading" }));
    try {
      const res = await fetch("/api/threads/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPosting((p) => ({ ...p, [key]: "error" }));
        return;
      }
      setPosting((p) => ({ ...p, [key]: "ok" }));
      setTimeout(() => setPosting((p) => ({ ...p, [key]: "idle" })), 1500);
    } catch {
      setPosting((p) => ({ ...p, [key]: "error" }));
    }
  };

  const postAllToThreads = async (generated: GeneratedPost) => {
    const key = `all-${generated.product_name}`;
    setPosting((p) => ({ ...p, [key]: "loading" }));
    try {
      const res = await fetch("/api/threads/post-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threads: generated.posts,
          reply_cta: generated.reply_cta
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPosting((p) => ({ ...p, [key]: "error" }));
        return;
      }
      setPosting((p) => ({ ...p, [key]: "ok" }));
      setTimeout(() => setPosting((p) => ({ ...p, [key]: "idle" })), 1500);
    } catch {
      setPosting((p) => ({ ...p, [key]: "error" }));
    }
  };

  return (
    <main className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6">
          <Link href="/" className="text-sm text-neutral-600 hover:underline">
            ← Back to Home
          </Link>
        </div>

        <h1 className="mb-6 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
          Bulk Post Generator
        </h1>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
          <h2 className="mb-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
            Upload CSV File
          </h2>

          <div className="mb-4 rounded-xl border-2 border-dashed border-neutral-300 p-6 text-center transition-colors hover:border-neutral-400">
            <FileUp className="mb-2 h-8 w-8 text-neutral-400" />
            <p className="mb-2 text-sm text-neutral-600">
              Click to upload or drag and drop
            </p>
            <input
              id="csv-upload"
              type="file"
              accept=".csv"
              onChange={handleUpload}
              disabled={uploading}
              className="hidden"
            />
            <label
              htmlFor="csv-upload"
              className="cursor-pointer rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-200"
            >
              Choose CSV File
            </label>
          </div>

          <p className="mb-4 text-xs text-neutral-500">
            Required columns: <code>product_name</code>, <code>tone</code>, <code>language</code>
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200">
                  <th className="px-3 py-2 font-medium text-neutral-600">Column</th>
                  <th className="px-3 py-2 font-medium text-neutral-600">Type</th>
                  <th className="px-3 py-2 font-medium text-neutral-600">Description</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-neutral-100">
                  <td className="px-3 py-2"><code>product_name</code></td>
                  <td className="px-3 py-2">Required</td>
                  <td className="px-3 py-2">Product name or description</td>
                </tr>
                <tr className="border-b border-neutral-100">
                  <td className="px-3 py-2"><code>product_url</code></td>
                  <td className="px-3 py-2">Optional</td>
                  <td className="px-3 py-2">Shopee/TikTok link</td>
                </tr>
                <tr className="border-b border-neutral-100">
                  <td className="px-3 py-2"><code>tone</code></td>
                  <td className="px-3 py-2">Optional</td>
                  <td className="px-3 py-2">Post tone (Santai & Racun Member, Profesional, etc.)</td>
                </tr>
                <tr className="border-b border-neutral-100">
                  <td className="px-3 py-2"><code>language</code></td>
                  <td className="px-3 py-2">Optional</td>
                  <td className="px-3 py-2">Bahasa Melayu / English / Manglish</td>
                </tr>
                <tr>
                  <td className="px-3 py-2"><code>media_caption</code></td>
                  <td className="px-3 py-2">Optional</td>
                  <td className="px-3 py-2">true/false for media caption</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Configuration Section */}
          {csvRows.length > 0 && (
            <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
              <h2 className="mb-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                Configure Settings
              </h2>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                    Tone
                  </label>
                  <select
                    value={selectedTone}
                    onChange={(e) => setSelectedTone(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
                  >
                    {TONES.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                    Language
                  </label>
                  <select
                    value={selectedLang}
                    onChange={(e) => setSelectedLang(e.target.value as typeof selectedLang)}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
                  >
                    {LANGUAGES.map(l => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                    Chain Length
                  </label>
                  <select
                    value={selectedChainCount}
                    onChange={(e) => setSelectedChainCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
                  >
                    {CHAIN_OPTIONS.map(n => (
                      <option key={n} value={n}>{n} posts</option>
                    ))}
                  </select>
                </div>

              </div>

              {/* Media File Upload */}
              <div className="mt-4 space-y-1.5">
                <label className="text-xs font-medium text-neutral-600 dark:text-neutral-400">Media Files (gambar/video)</label>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    setMediaFiles(prev => [...prev, ...files].slice(0, 10));
                  }}
                  className="w-full text-sm text-neutral-600 dark:text-neutral-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-neutral-100 file:text-neutral-700 hover:file:bg-neutral-200 dark:file:bg-neutral-800 dark:file:text-neutral-300"
                />
                {mediaFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {mediaFiles.map((file, i) => (
                      <span key={i} className="flex items-center gap-1 rounded-lg bg-neutral-100 px-2 py-1 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                        <span className="truncate max-w-[150px]">{file.name}</span>
                        <button
                          onClick={() => setMediaFiles(prev => prev.filter((_, idx) => idx !== i))}
                          className="text-neutral-500 hover:text-red-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  onClick={uploading ? stopGenerate : handleProcess}
                  disabled={uploading && !abortController || getSelectedRows().length === 0}
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-50"
                  style={{
                    backgroundColor: uploading ? "#dc2626" : "#171717",
                  }}
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {uploading ? "Stop Generate" : `Generate Posts (${getSelectedRows().length} selected)`}
                </button>
                <button
                  onClick={reset}
                  disabled={uploading}
                  className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200 px-3 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {/* Preview CSV Rows */}
          {csvRows.length > 0 && !results && (
            <div className="mt-4">
              <div className="mb-2 flex items-center gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedRows.size === csvRows.length && csvRows.length > 0}
                    onChange={toggleAllRows}
                    className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-500"
                  />
                  <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Select All ({csvRows.length})</span>
                </label>
                <span className="text-xs text-neutral-500">
                  {selectedRows.size} selected
                </span>
              </div>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {csvRows.map((row, i) => (
                  <div key={i} className="rounded-xl border border-neutral-200 bg-white p-3 text-sm dark:border-neutral-700 dark:bg-neutral-900">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedRows.has(i)}
                        onChange={() => toggleRow(i)}
                        className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-500"
                      />
                      <span className="text-neutral-600">Row {i + 1}:</span> {row.product_name}
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {uploading && csvRows.length === 0 && (
            <div className="mt-4 flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-neutral-600">Parsing CSV...</span>
            </div>
          )}
        </div>

        {/* Posting Progress */}
        {postingProgress && (
          <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20">
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium text-blue-700 dark:text-blue-300">
                Posting to Threads: {postingProgress.current} / {postingProgress.total}
              </span>
              <span className="text-sm text-blue-600 dark:text-blue-400">{postingProgress.product}</span>
            </div>
            <div className="h-2 bg-blue-100 rounded-full overflow-hidden dark:bg-blue-800">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${(postingProgress.current / postingProgress.total) * 100}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
              Delay between products: {selectedDelay}s
            </p>
          </div>
        )}

        {/* Results Section */}
        {generatedPosts.length > 0 && (
          <div className="mt-6 space-y-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
                Generated Posts ({generatedPosts.length} products)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-sm text-neutral-600 dark:text-neutral-400">Delay:</label>
                  <select
                    value={selectedDelay}
                    onChange={(e) => setSelectedDelay(Number(e.target.value))}
                    className="rounded-lg border border-neutral-200 px-2 py-1 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
                  >
                    {DELAY_OPTIONS.map(d => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                {postingProgress !== null ? (
                  <button
                    onClick={stopPost}
                    className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700"
                  >
                    <X className="h-4 w-4" />
                    Stop Posting
                  </button>
                ) : (
                  <button
                    onClick={postAllProductsToThreads}
                    disabled={postingProgress !== null}
                    className="flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Post All Products to Threads
                  </button>
                )}
                <button
                  onClick={downloadResults}
                  className="flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-1.5 text-sm font-medium text-green-700 hover:bg-green-100"
                >
                  <Download className="h-4 w-4" />
                  Export CSV
                </button>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => generatedPosts.forEach(copyAsMarkdown)}
                    className="flex items-center gap-1 rounded-lg border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    MD
                  </button>
                  <button
                    onClick={() => generatedPosts.forEach(copyAsJson)}
                    className="flex items-center gap-1 rounded-lg border border-neutral-200 px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    JSON
                  </button>
                </div>
                <button
                  onClick={reset}
                  className="flex items-center gap-1.5 rounded-lg bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-200"
                >
                  <RefreshCw className="h-4 w-4" />
                  New Upload
                </button>
              </div>
            </div>

            {generatedPosts.map((generated, gi) => (
              <section key={gi} className="space-y-4">
                <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-500">
                      {generated.product_name} — Thread Chain ({generated.posts.length} post)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => postAllToThreads(generated)}
                        disabled={posting[`all-${generated.product_name}`] === "loading"}
                        className="flex items-center gap-1 rounded-xl border border-neutral-900 px-3 py-2 text-sm font-medium transition-colors hover:bg-neutral-100 disabled:opacity-60 dark:border-neutral-100 dark:text-white"
                      >
                        {posting[`all-${generated.product_name}`] === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        {posting[`all-${generated.product_name}`] === "loading" ? "Posting..." : "Post All to Threads"}
                      </button>
                      <button
                        onClick={() => copyAll(generated)}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                      >
                        {copied === `all-${generated.product_name}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied === `all-${generated.product_name}` ? "Copied" : "Copy All"}
                      </button>
                    </div>
                  </div>

                  {generated.posts.map((t, i) => {
                    const charStatus = getCharStatus(t);
                    const isEditing = editingPost?.productIndex === gi && editingPost?.postIndex === i;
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
                                  onClick={() => saveEdit(gi, i)}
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
                            ) : (posting[`post-${gi}-${i}`] as string) === "loading" ? (
                              <button
                                onClick={stopPost}
                                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                              >
                                <X className="h-3.5 w-3.5" /> Stop
                              </button>
                            ) : (
                              <>
                                <button
                                  onClick={() => postToThreads(`post-${gi}-${i}`, t, generated.product_url)}
                                  disabled={posting[`post-${gi}-${i}`] === "loading"}
                                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800 disabled:opacity-60"
                                >
                                  {(posting[`post-${gi}-${i}`] as string) === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : posting[`post-${gi}-${i}`] === "ok" ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                                  {(posting[`post-${gi}-${i}`] as string) === "loading" ? "Posting..." : posting[`post-${gi}-${i}`] === "ok" ? "Posted" : "Post"}
                                </button>
                                <button
                                  onClick={() => copy(`post-${gi}-${i}`, t)}
                                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                >
                                  {copied === `post-${gi}-${i}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                  {copied === `post-${gi}-${i}` ? "Copied" : "Copy"}
                                </button>
                                <button
                                  onClick={() => duplicatePost(gi, i)}
                                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Duplicate
                                </button>
                                <button
                                  onClick={() => setEditingPost({ productIndex: gi, postIndex: i, text: t })}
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

                  {generated.reply_cta && (
                    <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-neutral-500">Reply CTA <span className="text-neutral-400">({generated.reply_cta.length} chars)</span></span>
                        <button
                          onClick={() => postToThreads(`cta-${gi}`, generated.reply_cta!, generated.product_url)}
                          disabled={posting[`cta-${gi}`] === "loading"}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 disabled:opacity-60"
                        >
                          {posting[`cta-${gi}`] === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : posting[`cta-${gi}`] === "ok" ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                          {posting[`cta-${gi}`] === "loading" ? "Posting..." : posting[`cta-${gi}`] === "ok" ? "Posted" : "Post to Threads"}
                        </button>
                        <button
                          onClick={() => copy(`cta-${gi}`, generated.reply_cta!)}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                        >
                          {copied === `cta-${gi}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied === `cta-${gi}` ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">{generated.reply_cta}</p>
                    </div>
                  )}

                  {generated.media_caption && (
                    <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-neutral-500">Media Caption <span className="text-neutral-400">({generated.media_caption.length} chars)</span></span>
                        <button
                          onClick={() => postToThreads(`media-${gi}`, generated.media_caption!, generated.product_url)}
                          disabled={posting[`media-${gi}`] === "loading"}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 disabled:opacity-60"
                        >
                          {posting[`media-${gi}`] === "loading" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : posting[`media-${gi}`] === "ok" ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                          {posting[`media-${gi}`] === "loading" ? "Posting..." : posting[`media-${gi}`] === "ok" ? "Posted" : "Post to Threads"}
                        </button>
                        <button
                          onClick={() => copy(`media-${gi}`, generated.media_caption!)}
                          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100"
                        >
                          {copied === `media-${gi}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied === `media-${gi}` ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">{generated.media_caption}</p>
                    </div>
                  )}
                </div>
              </section>
            ))}

            {results && results.results.some(r => !r.success) && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                <h3 className="font-medium text-red-700 mb-2">Errors:</h3>
                <ul className="space-y-1">
                  {results.results.filter(r => !r.success).map((r, i) => (
                    <li key={i} className="text-sm text-red-600">{r.product}: {r.error}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* History Section */}
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => setShowHistory(v => !v)} className="flex items-center gap-2 text-sm font-medium text-neutral-600 hover:underline">
              <Clock className="h-4 w-4" />
              {showHistory ? "Hide" : "Show"} Post History ({history.length})
            </button>
            {showHistory && selectedHistoryItems.size > 0 && (
              <button
                onClick={deleteSelectedHistory}
                className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-4 w-4" />
                Delete Selected ({selectedHistoryItems.size})
              </button>
            )}
          </div>
          {showHistory && (
            <div className="mt-4 space-y-3">
              <label className="flex items-center gap-2 cursor-pointer text-sm text-neutral-600">
                <input
                  type="checkbox"
                  checked={selectedHistoryItems.size === history.length && history.length > 0}
                  onChange={toggleAllHistory}
                  className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-500"
                />
                Select All ({history.length})
              </label>
              {history.map((h) => (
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
                      <button onClick={() => setGeneratedPosts([{
                        product_name: h.product,
                        posts: h.result.threads,
                        reply_cta: h.result.reply_cta,
                        media_caption: h.result.media_caption,
                      }])} className="mt-1 text-xs text-blue-600 hover:underline">
                        Load into results
                      </button>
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