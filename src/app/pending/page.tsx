"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Send, Check, X, Loader2, Eye, Copy, Trash2, Sparkles, RefreshCw } from "lucide-react";

type PendingPost = {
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

export default function PendingPostsPage() {
  const [pendingPosts, setPendingPosts] = useState<PendingPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    fetchPending();
  }, []);

  const fetchPending = async () => {
    try {
      const res = await fetch("/api/rss-process");
      const data = await res.json();
      if (res.ok) {
        setPendingPosts(data.pending_posts || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleProcess = async (id: string) => {
    setProcessingId(id);
    setMessage(null);

    try {
      const res = await fetch("/api/rss-process", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "process" }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Processing failed." });
        return;
      }

      setMessage({ type: "success", text: "Posts generated successfully!" });
      fetchPending();
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Processing failed." });
    } finally {
      setProcessingId(null);
    }
  };

  const handlePublish = async (id: string) => {
    setProcessingId(id);
    setMessage(null);

    try {
      const res = await fetch("/api/rss-process", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "publish" }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Publish failed." });
        return;
      }

      setMessage({ type: "success", text: `${data.post?.posted_count || "All"} posts published!` });
      fetchPending();
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Publish failed." });
    } finally {
      setProcessingId(null);
    }
  };

  const handleRemove = async (id: string) => {
    if (!confirm("Remove this post from queue?")) return;

    try {
      const res = await fetch(`/api/rss-process?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchPending();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const copyPost = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ type: "success", text: "Copied to clipboard!" });
    } catch {}
  };

  return (
    <main className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-sm text-neutral-600 hover:underline">
            ← Back to Home
          </Link>
          <button
            onClick={fetchPending}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <h1 className="mb-6 text-2xl font-bold text-neutral-900 dark:text-neutral-100">
          Pending Posts Queue
        </h1>

        {message && (
          <div
            className={`mb-6 flex items-center gap-2 rounded-lg p-3 text-sm ${
              message.type === "success"
                ? "bg-green-50 text-green-700"
                : "bg-red-50 text-red-700"
            }`}
          >
            {message.type === "success" ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
            {message.text}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-neutral-400" />
          </div>
        ) : pendingPosts.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center dark:border-neutral-700 dark:bg-neutral-900">
            <Sparkles className="mx-auto mb-3 h-12 w-12 text-neutral-300" />
            <h3 className="mb-2 text-lg font-medium text-neutral-900 dark:text-neutral-100">
              No Pending Posts
            </h3>
            <p className="text-neutral-500">
              Add RSS feeds in <Link href="/rss-config" className="text-blue-600 hover:underline">RSS Config</Link>
              or use <Link href="/bulk-upload" className="text-blue-600 hover:underline">Bulk Upload</Link> to generate posts.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingPosts.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900"
              >
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <h3 className="font-medium text-neutral-900 dark:text-neutral-100">
                      {post.product_name}
                    </h3>
                    <p className="text-xs text-neutral-500">{post.product_url}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-xs font-medium rounded ${
                        post.status === "pending"
                          ? "bg-yellow-100 text-yellow-700"
                          : post.status === "processing"
                          ? "bg-blue-100 text-blue-700"
                          : post.status === "completed"
                          ? "bg-green-100 text-green-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {post.status}
                    </span>
                    <button
                      onClick={() => handleRemove(post.id)}
                      className="text-neutral-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {post.status === "pending" && (
                  <button
                    onClick={() => handleProcess(post.id)}
                    disabled={processingId === post.id}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {processingId === post.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {processingId === post.id ? "Generating..." : "Generate Posts"}
                  </button>
                )}

                {post.status === "completed" && post.posts && post.posts.length > 0 && (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-neutral-500">
                        Generated Posts ({post.posts.length})
                      </span>
                      {post.published_post_ids && post.published_post_ids.length > 0 && (
                        <span className="text-xs text-green-600">✓ Published to Threads</span>
                      )}
                    </div>

                    {post.posts.map((p, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-medium text-neutral-500">Post {i + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => copyPost(p)}
                              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </button>
                          </div>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-neutral-900 dark:text-neutral-100">{p}</p>
                      </div>
                    ))}

                    {post.reply_cta && (
                      <div className="rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-medium text-neutral-500">Reply CTA</span>
                          <button
                            onClick={() => copyPost(post.reply_cta!)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </button>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-neutral-900 dark:text-neutral-100">{post.reply_cta}</p>
                      </div>
                    )}

                    {post.media_caption && (
                      <div className="rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-medium text-neutral-500">Media Caption</span>
                          <button
                            onClick={() => copyPost(post.media_caption!)}
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </button>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-neutral-900 dark:text-neutral-100">{post.media_caption}</p>
                      </div>
                    )}

                    {!post.published_post_ids && (
                      <button
                        onClick={() => handlePublish(post.id)}
                        disabled={processingId === post.id}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {processingId === post.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        {processingId === post.id ? "Publishing..." : "Publish All to Threads"}
                      </button>
                    )}
                  </div>
                )}

                {post.status === "failed" && (
                  <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-400">
                    Error: {post.error || "Unknown error"}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}