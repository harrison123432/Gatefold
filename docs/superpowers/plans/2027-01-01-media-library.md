# Private media library implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A private website where a few people upload films and TV shows, watch them on any device, and carry on where they left off.

**Architecture:** One Cloudflare Worker (Hono) serves `/api/*` and the built React site. D1 holds profiles, sessions, items, upload parts and progress. R2 holds videos and pictures and is only reachable through the Worker, after a login check.

**Tech Stack:** TypeScript, Hono, React, Vite, Vitest, Playwright, Wrangler.

**Spec:** docs/superpowers/specs/2027-01-01-media-library-design.md

## Global Constraints
- Everything lives in `media/`; no code shared with Gatefold.
- Only MP4 with 8-bit H.264 video and AAC sound (or no sound); anything else says "needs converting".
- Every `/api` route except sign-up, log-in and "who am I" needs a session.
- New profiles need the owner's `INVITE_CODE`; if it is unset, sign-up is off.

## Review Focus
1. Upload interrupted: choosing the same file again continues it (Task 1).
2. Seeking and odd `Range` headers: right bytes, or 416 (Task 1).
3. Finished episode: Continue Watching offers the next, or nothing after the last (Task 2).
4. Messy file names such as `Show.Name.S01E02.1080p.mp4` (Task 2).
5. Opening a film on a second device must not reset its place to 0 (Task 3).

### Task 1: Server
Files: `migrations/0001_init.sql`, `worker/{index,auth,uploads,items}.ts`, `tests/{server.ts,api.test.ts}`
- [x] API tests against a real local Worker: login, invite, lock-out, upload, resume, range, per-profile progress, permissions
- [x] Implement; tests pass; commit

### Task 2: Shared rules
Files: `shared/{types,names,watching,mp4}.ts`, `tests/shared.test.ts`
Produces: `parseName(file)`, `nextEpisode(items, item)`, `continueWatching(items)`, `isFinished(position, duration)`, `inspectMp4(blob)`
- [x] Tests, implementation, commit

### Task 3: Website
Files: `web/*`, `public/*`, `e2e/watch.mjs`
- [x] Log in, Home, show page, upload, player with resume and auto-next, installable
- [x] Browser test: upload real H.264 files, watch, resume in a second browser, auto-next, phone size

### Task 4: Running it
Files: `media/README.md`
- [x] Local use, going live, costs, limits

The Apple TV app is in `media/appletv`, built and tested by `.github/workflows/appletv.yml`.
