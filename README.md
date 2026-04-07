# AI Lens

Unified analytics dashboard for Claude Code and Codex CLI. Reads from both `~/.claude/` and `~/.codex/` — no telemetry, no cloud.

## Features

- **Unified overview** — combined token usage, model distribution, source breakdown (Claude Code vs Codex), peak hours
- **Cross-tool chain tracking** — trace conversations that span Claude Code and Codex (e.g. when CC spawns a Codex agent)
- **Combined cost analytics** — per-model breakdown across both Anthropic and OpenAI pricing, daily cost chart, cost by project
- **Projects** — sessions grouped by working directory across both tools
- **Session replay** — full turn-by-turn conversation replay with tool calls, reasoning/thinking, token tracking
- **Activity heatmap** — GitHub-style contribution calendar, streaks, day-of-week patterns
- **Tools analysis** — tool ranking, MCP server breakdown, feature adoption, version history
- **History** — searchable prompt history
- **Settings** — config viewer, MCP server list
- Dark/light theme, real-time updates (5s polling)

## Quick Start

```bash
git clone https://github.com/dskehan/ai-lens.git
cd ai-lens
npm install
npm run dev
```

## How It Works

AI Lens reads from both `~/.claude/` (Claude Code) and `~/.codex/` (Codex CLI) simultaneously:

- **Claude Code**: JSONL session files from `~/.claude/projects/`, stats from `stats-cache.json`
- **Codex CLI**: SQLite `state_5.sqlite` for metadata, JSONL rollout files from `~/.codex/sessions/`

Sessions are merged into a unified view with source tagging. Cross-tool chains are detected when Claude Code sessions spawn Codex tasks.

## Data Sources

| Path | Source | What |
|------|--------|------|
| `~/.claude/projects/**/*.jsonl` | Claude Code | Session transcripts |
| `~/.claude/stats-cache.json` | Claude Code | Aggregated stats |
| `~/.codex/state_5.sqlite` | Codex CLI | Session metadata, token counts |
| `~/.codex/sessions/**/*.jsonl` | Codex CLI | Full session rollouts |
| `~/.codex/history.jsonl` | Codex CLI | Prompt history |
| `~/.codex/config.toml` | Codex CLI | Settings, MCP servers |

## Tech Stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS v4 · Recharts · better-sqlite3 · SWR

## License

MIT
