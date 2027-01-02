# Matinee

A private website for your own films and TV shows. Upload a video once, watch it on any device, and carry on where you left off. It's a separate product from Gatefold and shares no code with it, so this folder can move to its own repository.

"Matinee" is a working name.

## Try it on your computer

You need [Node.js](https://nodejs.org) 22.19 or newer, on Windows or on a Mac with macOS 13.5 or later. Cloudflare's tools don't run on older versions of macOS.

```sh
cd media
npm install
cp .dev.vars.example .dev.vars   # then choose your own invite code in .dev.vars
npm run dev                      # open the address it prints
```

Videos added this way stay on that computer, in `media/.wrangler`.

## Put it online

You need a [Cloudflare](https://dash.cloudflare.com/sign-up) account with R2 storage turned on. Run these in `media`:

```sh
npx wrangler login
npx wrangler d1 create matinee               # copy the database_id it prints into wrangler.jsonc
npx wrangler r2 bucket create matinee-media
npx wrangler deploy --dry-run                # checks the settings without changing anything
npm run deploy                               # prints your website's address
npx wrangler secret put INVITE_CODE          # type a long code that only you know
```

Make your own profile first: the first profile is the owner, who can edit or delete anything. Then give the invite code to anyone you want to let in. Until the code is set, nobody can make a profile.

`MAX_STORAGE_GB` in `wrangler.jsonc` stops uploads at 500 GB so the bill can't run away. R2 costs are on [Cloudflare's pricing page](https://developers.cloudflare.com/r2/pricing/).

Logging in does deliberately slow password maths, which can go over the [10 ms per request](https://developers.cloudflare.com/workers/platform/limits/) that Cloudflare's free plan allows. If logging in fails online, switch the account to the [Workers Paid plan](https://developers.cloudflare.com/workers/platform/pricing/), which starts at $5 a month.

## Put it on a device

- **iPhone:** open the site in Safari, tap Share, then Add to Home Screen.
- **Windows:** open the site in Edge or Chrome and choose Install from the address bar or menu.
- **Apple TV:** has its own app, in `appletv`. See below.

## Apple TV app

It needs tvOS 17 or later. It plays from your library, keeps your place and starts the next episode. Adding, editing and deleting videos stays on the website.

GitHub builds it after each change, on its own Macs: open **Actions**, then **Apple TV app**, and download **Matinee-unsigned** from the newest run with a green tick. Apple only lets a TV run signed apps, so that file has to be signed while it's installed:

- **With a recent Mac (macOS 14.5 or later for Xcode 16):** open `appletv/Matinee.xcodeproj` in Xcode, choose your team under Signing, and run it on the Apple TV.
- **Without one:** a sideloading tool such as [atvloadly](https://github.com/bitxeno/atvloadly) signs and installs it from Windows. It's made by other people and hasn't been tried with this app. Its makers advise using a separate Apple Account.

With a free Apple Account the app stops opening after 7 days unless it's signed again.

## What it plays

MP4 files with ordinary (8-bit) H.264 video and AAC sound. Anything else is turned away with the reason before it uploads. Matinee Uploader, below, converts other files.

### Matinee Uploader (Windows)

A small program in `uploader` that gets videos ready for the website. Open **Matinee Uploader.cmd** and choose a folder, or drop files on it. The finished MP4s go in a **Ready to upload** folder beside the originals, which are never changed. You then add them on the website.

- Videos that are already H.264 are moved into an MP4 in seconds with no quality lost. Anything else is converted.
- It tests short pieces of each video, and compresses the whole video if that looks worthwhile. Each result is scored against the original. A compressed copy is only kept in place of a lossless one if it scores at least 93 out of 100 and is at least 15% smaller.
- You choose the picture size when it starts: the same as the original (up to 1080p), or 720p for smaller files. 720p videos go in **Ready to upload 720p**. Their score is for the compression, and doesn't count the detail lost by going down to 720p.
- It keeps one soundtrack, English if there is one, and leaves subtitles out, because the library doesn't show them.
- H.265 files can come out bigger, because H.264 needs more space for the same picture.

The first run downloads [FFmpeg](https://ffmpeg.org), about 106 MB.

## Limits

- There's no way to reset a forgotten password yet.
- Everyone with a profile sees the whole library.
- Uploads need the page kept open. If one is interrupted, choose the same file again within 6 days and it carries on.

## How the code is laid out

| Folder | What it does |
| --- | --- |
| `worker` | The server: profiles, uploads, library, playback, saved places. |
| `shared` | Rules used on both sides: file names, Continue watching, the MP4 check. |
| `web`, `public` | The website. |
| `migrations` | The database's tables. |
| `windows` | `Matinee.exe`: the website in its own window. Build it with `dotnet build windows -c Release -p:Address=<your address>`, or leave the address out and it asks the first time. |
| `uploader` | The Windows program that converts and compresses videos. |
| `appletv` | The Apple TV app. `project.rb` rebuilds its Xcode project after files are added. |

## Tests

```sh
npm test            # server and rules, against a real local server; needs ffmpeg
npm run test:e2e    # uploads and watches real videos in a browser; needs ffmpeg and Playwright
```
