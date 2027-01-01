# Private media library: design

Status: approved in conversation on 2027-01-01. Items marked (builder's call) were not discussed.

## Intent
Upload your own films and TV shows once, then watch them on iPhone, Apple TV and Windows. A login remembers what each person is watching and how far in they are. Assumed to be for the owner and perhaps family, not a public service.

## Goals, in build order
1. Server and website: username and password profiles; drag in videos; sorted into Movies and TV Shows by season and episode.
2. Watching: Home opens on Continue Watching; position saves every few seconds and resumes on any device; next episode plays automatically; history is separate for each profile.
3. Windows and iPhone: the website, installable to the desktop or home screen.
4. Apple TV: a native SwiftUI app with the same login and library, driven by the remote. Needs a Mac to build, so it gets its own plan.

## Non-goals for now
Converting video, public sign-up, offline downloads, Google Drive.

## Must not happen
- Videos reachable without logging in.
- Strangers creating profiles and running up the storage bill.
- Losing someone's place when they change device.

## Constraints
- MP4 (H.264) first. Anything else gets a clear "needs converting" message.
- Files are several GB, so uploads go in parts and can be retried; playback must support seeking.

## Approaches
- Online storage, Cloudflare R2 (picked): works anywhere with nothing left on; $0.015 per GB a month after 10 GB free.
- A computer at home: no storage bill, but must stay on and depends on home upload speed.
- Google Drive: rejected because of download quota blocks.
- Jellyfin: an existing free option, mentioned to the owner, who chose to build.

## How it is made (builder's calls)
- Separate product in its own `media/` folder, sharing no code with the Gatefold music player, so it can move to its own repository later.
- One Cloudflare Worker serves the API and website; D1 holds profiles, library and progress; R2 holds videos and stays private.
- React, TypeScript and Vite for the website, as Gatefold already uses.
- Creating a profile needs an invite code the owner sets. All profiles share one library.
- Runs and is tested locally without a Cloudflare account; going live needs the owner's account.
