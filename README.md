# Skim Cepat Kaya

> **AI-powered affiliate post generator for Threads** — Turn product links into natural, Malaysian-style thread chains that actually convert.

Built for Malaysian affiliate marketers who want to post like a real person, not a bot.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| **🎯 Single Generator** | Paste a Shopee/TikTok Shop link → get 2-5 post thread chain + reply CTA + media caption |
| **📦 Bulk Upload** | CSV in → multiple products processed at once with configurable delays |
| **🤖 RSS Automation** | Add RSS feeds → auto-fetch new products → generate → queue for review → publish |
| **🎭 4 Tones** | *Santai & Racun Member*, *Profesional & Yakin*, *Lawak & Santai*, *Serius & Berinformasi* |
| **🌐 3 Languages** | Bahasa Melayu, English, Manglish (code-switched) |
| **✏️ Edit & Regenerate** | Tweak individual posts, duplicate, regenerate single posts in context |
| **📋 Copy Formats** | Copy as plain text, Markdown, or JSON |
| **📱 Direct Post to Threads** | One-click publish thread chains via Meta Threads API |
| **🌙 Dark Mode** | Full theme support with persistence |
| **💾 Local History** | Last 50 generations saved in browser |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- npm / pnpm / yarn / bun

### 1. Clone & Install
```bash
git clone https://github.com/syafiqlah/Affiliate-Script-for-Malaysian.git
cd Affiliate-Script-for-Malaysian
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env.local
```

Edit `.env.local` with your keys:

```env
# Google Gemini API (required for AI generation)
# Get from: https://aistudio.google.com/app/apikey
GEMINI_API_KEY=your_actual_key_here

# Threads API (required for posting to Threads)
# Get from: https://developers.facebook.com/apps/
# 1. Create app → Add "Threads" product
# 2. Generate access token with "threads_basic" and "threads_content_publish" scopes
# 3. Get User ID from: https://graph.threads.net/v1.0/me?fields=id&access_token=YOUR_TOKEN
THREADS_ACCESS_TOKEN=your_actual_token_here
THREADS_USER_ID=your_numeric_user_id_here
```

### 3. Run Development
```bash
npm run dev
```

Open http://localhost:3000

---

## 📖 Usage Guide

### Single Post Generator (`/`)
1. **Choose mode**: URL (auto-scrape) or Manual input
2. **Paste product link** (Shopee, TikTok Shop, etc.) or write description
3. **Select tone** — e.g., "Santai & Racun Member" for casual Malaysian style
4. **Select language** — Bahasa Melayu / English / Manglish
5. **Optional**: Add audience, enable media caption, set chain length (2/3/5 posts)
6. **Generate** → Edit individual posts if needed → Copy or Post to Threads

### Bulk Upload (`/bulk-upload`)
1. **Prepare CSV** with columns:
   ```csv
   product_name,product_url,tone,language,content,hashtag,media_caption
   "Mini Turbo Fan","https://shopee.com.my/...","Santai & Racun Member","Bahasa Melayu","angin kuat, bateri 8 jam","",true
   ```
2. **Upload CSV** → Review parsed rows
3. **Configure defaults** (tone, language, chain length, delay between products)
4. **Generate all** → Review results → Export CSV or Post to Threads with delay

### RSS Automation (`/rss-config` + `/pending`)
1. **Add RSS feeds** in `/rss-config` (name, URL, frequency: hourly/daily)
2. **RSS items auto-fetch** → appear in `/pending` queue with "pending" status
3. **Click "Generate Posts"** on each item → AI creates thread chain
4. **Review/edit** → Click "Publish All to Threads" when ready
5. **Published items** show ✓ with Threads post IDs

---

## 🏗️ Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── generate/route.ts         # Single generation (scrape + Gemini)
│   │   ├── regenerate/route.ts       # Regenerate single post in chain
│   │   ├── bulk-process/route.ts     # Bulk CSV processing
│   │   ├── rss-process/route.ts      # RSS fetch, queue, generate, publish
│   │   └── threads/
│   │       ├── post/route.ts         # Single Threads post
│   │       └── post-all/route.ts     # Thread chain with 3s delays
│   ├── bulk-upload/page.tsx          # Bulk CSV UI
│   ├── pending/page.tsx              # RSS queue + publish
│   ├── rss-config/page.tsx           # RSS feed management
│   ├── page.tsx                      # Main generator
│   ├── layout.tsx                    # Root layout + fonts
│   ├── globals.css                   # Tailwind + theme CSS
│   └── theme-toggle.tsx              # Dark/light toggle
├── lib/                              # (empty - no external deps)
└── ...
```

---

## 🔧 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run start` | Run production server |
| `npm run lint` | ESLint check |

---

## 🌐 Deploy to Vercel

1. Push to GitHub
2. Import project in Vercel
3. Add Environment Variables in Vercel dashboard:
   - `GEMINI_API_KEY`
   - `THREADS_ACCESS_TOKEN`
   - `THREADS_USER_ID`
4. Deploy

> **Note**: For scheduled posting, you'd need a cron service (Vercel Cron, GitHub Actions, or external). The current version runs on-demand only.

---

## 🤝 Contributing

1. Fork the repo
2. Create feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push: `git push origin feature/amazing-feature`
5. Open a Pull Request

Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details.

---

## 📝 License

MIT License — see [LICENSE](LICENSE) for details.

---

## ⚠️ Disclaimer

This tool generates affiliate marketing content. Use responsibly:
- Comply with platform Terms of Service (Threads, Shopee, TikTok Shop)
- Disclose affiliate relationships per Malaysian MCMC guidelines
- Don't spam — respect rate limits and your audience
- The AI may hallucinate product details; always verify before posting

---

## 🙏 Acknowledgments

- [Next.js](https://nextjs.org/) — React framework
- [Google Gemini](https://ai.google.dev/) — AI generation
- [Meta Threads API](https://developers.facebook.com/docs/threads) — Publishing
- [Jina AI](https://jina.ai/) — URL content extraction
- [Tailwind CSS](https://tailwindcss.com/) — Styling
- [Lucide React](https://lucide.dev/) — Icons