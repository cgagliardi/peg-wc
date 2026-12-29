---
name: session-handoff
description: >-
  Use this skill at the end of a milestone, before pausing for user input, or when
  wrapping up a working session to update .agents/memory/STATE.md, DECISIONS.md,
  and SCRATCH.md and verify a clean git checkpoint.
---

# Session Handoff

Keep persistent agent memory accurate and concise across sessions.

## Procedure

> **Local & Gitignored:** `.agents/memory/` is gitignored and local-only. If `STATE.md`, `DECISIONS.md`, or `SCRATCH.md` are not already present, create them. Never stage or commit files under `.agents/memory/`.
>
> **Parallel Worktrees:** On non-`main` parallel topic-branch worktrees, skip editing `.agents/memory/STATE.md` and `.agents/memory/DECISIONS.md` to avoid overwriting local state. Summarize proposed memory updates in your final handoff response and apply them on `main` after merging.

1. **Update `.agents/memory/STATE.md`:**
   - Update `Last updated` date and `Current phase`.
   - Check off completed items in the Milestone Roadmap and add newly discovered subtasks where they belong.
   - Record any newly discovered environment constraints, failing tests, or blocked items.
   - Refresh `Open Questions Awaiting User Input` (remove answered ones, add new ones).
   - Write 2–4 concrete `Next Actions` that a fresh session can execute immediately.
2. **Update `.agents/memory/DECISIONS.md`:**
   - Append a numbered `ADR-NNN` entry for any non-obvious architectural, API, DOM/CSS, or tooling decision made during the session (especially answers from the user).
3. **Tidy `.agents/memory/SCRATCH.md`:**
   - Move durable facts out to `STATE.md` or `DECISIONS.md`.
   - Keep only active investigation notes or browser quirk tables.
   - Verify no secrets (`.env`, API keys, npm tokens) or personal/sensitive data were written into memory files.
4. **Check Git Status, Checkpoint & Cleanup:**
   - Run `git status` to ensure no ignored/sensitive files (`.env`, `data/`, `*.db`, `dist/`, `.agents/memory/`) are untracked or staged.
   - If changes represent a clean, verified checkpoint or logical slice, make a small, focused commit with a concise descriptive message.
   - If a temporary branch or worktree was created for this session and has been merged into `main`, remove it (`git worktree remove <path>` and `git branch -d <branch>`).
