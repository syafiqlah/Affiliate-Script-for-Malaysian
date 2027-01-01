"use client";

import { useState } from "react";
import Link from "next/link";
import { Rss, Plus, RefreshCw, CheckCircle, AlertCircle, Loader2 } from "lucide-react";

type RSSFeed = {
  id: string;
  url: string;
  name: string;
  active: boolean;
  frequency: "hourly" | "daily";
  lastChecked?: string;
};

export default function RSSConfigPage() {
  const [feeds, setFeeds] = useState<RSSFeed[]>([
    {
      id: "1",
      name: "Product Blog RSS",
      url: "https://example.com/rss.xml",
      active: true,
      frequency: "hourly",
      lastChecked: "2 hours ago",
    },
  ]);
  const [newUrl, setNewUrl] = useState("");
  const [newName, setNewName] = useState("");
  const [frequency, setFrequency] = useState<"hourly" | "daily">("hourly");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const addFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl || !newName) return;

    setLoading(true);
    setMessage(null);

    try {
      // Validate RSS feed
      const res = await fetch("/api/rss-process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rss_url: newUrl }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessage({ type: "error", text: data.message || "Failed to validate feed." });
        return;
      }

      setFeeds([
        ...feeds,
        {
          id: crypto.randomUUID(),
          name: newName,
          url: newUrl,
          active: true,
          frequency,
          lastChecked: "Just now",
        },
      ]);
      setNewUrl("");
      setNewName("");
      setMessage({ type: "success", text: "Feed added successfully!" });
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Failed to add feed." });
    } finally {
      setLoading(false);
    }
  };

  const toggleFeed = (id: string) => {
    setFeeds(feeds.map((f) => (f.id === id ? { ...f, active: !f.active } : f)));
  };

  const removeFeed = (id: string) => {
    setFeeds(feeds.filter((f) => f.id !== id));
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
          RSS Feed Automation
        </h1>

        {/* Add Feed Form */}
        <div className="mb-8 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
          <h2 className="mb-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
            Add New RSS Feed
          </h2>

          <form onSubmit={addFeed} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                Feed Name
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Tech Deals Blog"
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                RSS Feed URL
              </label>
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://example.com/feed.xml"
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700 dark:text-neutral-300">
                Check Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as "hourly" | "daily")}
                className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-800"
              >
                <option value="hourly">Every Hour</option>
                <option value="daily">Daily</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loading || !newUrl || !newName}
              className="flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-neutral-100 dark:text-neutral-900"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Feed
            </button>
          </form>

          {message && (
            <div
              className={`mt-4 flex items-center gap-2 rounded-lg p-3 text-sm ${
                message.type === "success"
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {message.type === "success" ? (
                <CheckCircle className="h-4 w-4 flex-shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
              )}
              {message.text}
            </div>
          )}
        </div>

        {/* Existing Feeds */}
        <div>
          <h2 className="mb-4 text-lg font-semibold text-neutral-900 dark:text-neutral-100">
            Configured Feeds ({feeds.length})
          </h2>

          <div className="space-y-3">
            {feeds.map((feed) => (
              <div
                key={feed.id}
                className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white p-4 shadow-sm dark:border-neutral-700 dark:bg-neutral-900"
              >
                <div className="flex items-start gap-3">
                  <Rss className="mt-1 h-5 w-5 text-neutral-400" />
                  <div>
                    <h3 className="font-medium text-neutral-900 dark:text-neutral-100">
                      {feed.name}
                    </h3>
                    <p className="text-xs text-neutral-500">{feed.url}</p>
                    <div className="mt-1 flex items-center gap-3 text-xs text-neutral-400">
                      <span>{feed.frequency}</span>
                      {feed.lastChecked && <span>Checked: {feed.lastChecked}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleFeed(feed.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      feed.active
                        ? "bg-green-100 text-green-700"
                        : "bg-neutral-100 text-neutral-600"
                    }`}
                  >
                    {feed.active ? "Active" : "Paused"}
                  </button>
                  <button
                    onClick={() => removeFeed(feed.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}