# Contributing to Skim Cepat Kaya

Thank you for wanting to contribute! 🎉

## Ways to Contribute

- 🐛 **Bug reports** — Found something broken? Open an issue
- 💡 **Feature requests** — Have an idea? Open an issue
- 📝 **Documentation** — Fix typos, improve guides
- 🔧 **Code** — Fix bugs, add features, improve performance

## Development Setup

```bash
# 1. Fork & clone
git clone https://github.com/syafiqlah/Affiliate-Script-for-Malaysian.git
cd Affiliate-Script-for-Malaysian

# 2. Install deps
npm install

# 3. Copy env template
cp .env.example .env.local
# Add your API keys to .env.local

# 4. Run dev server
npm run dev
```

## Code Style

- **TypeScript** — Strict mode enabled
- **ESLint** — Run `npm run lint` before committing
- **Prettier** — Not configured; match existing style
- **Tailwind CSS** — Use utility classes; no custom CSS unless needed

## Commit Convention

Use conventional commits:

```
feat: add new tone option
fix: handle empty RSS feed gracefully
docs: update README deployment section
refactor: extract API client to lib/
test: add unit tests for CSV parser
```

## Pull Request Process

1. **Branch from `main`** — `git checkout -b feat/your-feature`
2. **Make focused changes** — One feature/fix per PR
3. **Run checks** — `npm run lint && npm run build`
4. **Update docs** — If UI/UX changes, update README
5. **Open PR** — Fill the template, link related issues

## Reporting Issues

Use the issue templates. Include:
- Steps to reproduce
- Expected vs actual behavior
- Screenshots (for UI bugs)
- Environment (OS, Node version, browser)

## Code of Conduct

Be respectful. No harassment, discrimination, or spam. We follow the [Contributor Covenant](https://www.contributor-covenant.org/version/2/1/code_of_conduct/).

---

**Questions?** Open a discussion or issue — happy to help!