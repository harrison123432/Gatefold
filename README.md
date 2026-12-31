# Gatefold

A music player where you control how everything looks. Play your own MP3, FLAC and WAV files, follow synced lyrics, and restyle colours, backgrounds, layout, player and lyrics in the Appearance Studio. Looks can be exported as `.theme.json` files and shared.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev       # open the address it prints
npm run build     # makes dist/index.html, one file you can host or open directly
npm run test:web  # checks the website, with stand-ins for Spotify
npm run desktop   # opens the desktop app
npm run dist      # makes an installer for the system you are on, in release/
```

## Where music comes from

- **Your files.** Add them from Your Library or drop them on the window. Titles, artists, albums, artwork and lyrics are read from the file. They stay in your browser's storage on your device.
- **Audius.** Search has an "Audius online" filter for streaming from the open Audius network.
- **LRCLIB.** Finds lyrics for your songs as you add them, sending only each song's title and artist. You can turn this off in Settings.

## Lyrics

Gatefold tidies up song names, asks LRCLIB, and only uses timings from a recording of the same length. It prefers word-by-word timing. The Lyrics screen finds a song by its words, shows which songs have none, and takes `.lrc` files, matched by file name or by the names inside. A song's menu lets you pick another result, edit, time by line or by syllable, and save an `.lrc` file. Spotify songs have a button that opens Spotify for its own lyrics.

## Other sources

- **One main source.** Settings has a Main source, Spotify or YouTube, chosen once. Search and Home follow it. The two are never on together, because of Spotify's rules, and your own files work with either.
- **YouTube.** Plays in [YouTube's own embedded player](https://developers.google.com/youtube/iframe_api_reference), with synced lyrics beside it. You add a free API key of your own; the setup page lists the steps. [YouTube's rules](https://developers.google.com/youtube/terms/developer-policies) mean the video stays in view with nothing over it, pauses when the window is hidden, and can't be turned into sound only. A key allows [100 searches a day](https://developers.google.com/youtube/data/determine_quota_cost).
- **Spotify (desktop app and website).** Signs in on Spotify's own page, and needs Premium. The desktop app plays through your own Spotify app. The website plays in the page, with Spotify's Web Playback SDK. You make a free Spotify developer app and paste its Client ID into Gatefold; the Spotify screen lists the steps. No client secret is used.

[Spotify's developer rules](https://developer.spotify.com/policy) shape how that works: its songs have their own screen and queue, with no synced lyrics, crossfade, speed control or sound-following visuals, covers are shown untouched, and Audius is off while Spotify is connected. Nothing from Spotify is written to the library. A new developer app is for its owner and up to five invited people, and is for personal use.

## Desktop app

`electron/` holds the desktop shell. It opens the same built page from its own `gatefold://` address, with no access to the computer beyond the fixed list in `preload.cjs`: the mini player, Discord status, Spotify sign-in, updates and the title bar. `.github/workflows/desktop.yml` builds Windows, macOS and Linux installers on every push to `main`. Pushing a version tag such as `v1.1.0` that matches `package.json` also makes a public release, which is where installed copies look for updates.

The installers aren't signed with a paid certificate, so Windows shows a warning the first time, and macOS won't update itself.

Discord status is off until you turn it on in Settings and paste the Application ID of a free app from [Discord's developer portal](https://discord.com/developers/applications). It isn't used for Spotify songs, because Spotify has its own Discord link.

## Website

The built `dist/` folder is a complete website for phones and computers where nothing can be installed. It can be added to a phone's home screen and opens without a connection. `.github/workflows/pages.yml` puts it on GitHub Pages, but only from `main`, and only once Pages is turned on in the repository's settings with GitHub Actions as the source.

For Spotify, add the site's address (the Spotify screen shows it) as a second redirect address in your Spotify developer app. Each device signs in separately. Songs you import, playlists and looks also stay on the device they were made on; use Export Profile and Back up settings to move looks and playlists.

## How the code is laid out

| Folder | What it does |
| --- | --- |
| `src/theme` | Theme schema, starter profiles, import and export, colour tools. `schema.ts` is the one place that lists every setting. |
| `src/audio` | Sound engine and queue. Knows nothing about themes. |
| `src/library` | Storage, file import, playlists and search ranking. |
| `src/lyrics` | LRC reader, synced display, lyrics editor. |
| `src/station` | The endless station: picks songs from your likes, plays and skips. |
| `src/providers` | Audius, LRCLIB, Spotify, YouTube, and which one is the main source. |
| `src/web`, `public` | Website: Spotify's web player, home screen icon and offline copy. |
| `src/youtube` | YouTube's player and the place kept for its video. |
| `src/desktop`, `electron` | Mini player and desktop shell. |
| `src/background` | Still and animated backgrounds. |
| `src/studio` | Appearance Studio. Its controls are generated from the schema. |
| `src/screens`, `src/ui`, `src/app` | Pages, shared components, app shell and settings. |

To add a new setting, add one line to `src/theme/schema.ts`, use the value in `src/theme/css.ts` or a component, and list it in a panel in `src/studio/panels.tsx`. Types, defaults, import checks and the control follow from the schema.

## Profile files

Imported files are treated as untrusted. Each value is checked against the schema, pictures must be PNG, JPEG, WebP or GIF data inside the file, links and scripts are rejected, and anything unsupported is listed before you apply. Video backgrounds stay on your device and are not exported.

## Tests

```sh
npm test                          # logic, lyrics matching and audio
npx playwright install chromium   # once
npm run build && npm run preview  # leave running, then in another terminal:
npm run test:e2e                  # needs ffmpeg
npm run test:desktop              # the desktop app, with stand-ins for Spotify and Discord
```

## Keyboard

Space plays and pauses, left and right arrows skip 5 seconds, Shift with an arrow changes song, `M` mutes, `L` opens lyrics, `F` fills the screen, `/` opens search, and Ctrl+Z undoes in the Studio.
