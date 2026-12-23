<div align="center">

<img src="docs/icon.png" width="112" alt="Deckhand icon">

# Deckhand

**A calm, careful cleanup app for your Mac's menu bar.**

See what is filling your disk, clear what is safe, uninstall apps with their leftovers,<br>and find duplicate files. Everything stays on your Mac.

![Platform](https://img.shields.io/badge/macOS-13%2B-1f6feb)
![Chips](https://img.shields.io/badge/Apple%20Silicon%20%26%20Intel-supported-1f6feb)
![Dependencies](https://img.shields.io/badge/dependencies-none-2ea44f)
![License](https://img.shields.io/badge/license-MIT-2ea44f)

**[Download for Mac](https://github.com/AbuShyedHemel/storage-cleaner/releases/latest)** · [Install](#installation) · [Features](#features) · [Safety](#safety) · [How it works](#how-it-works)

<img src="docs/video.gif" width="860" alt="Deckhand product video: a cluttered desk clears itself, then the app cleans caches, uninstalls an app, finds duplicates and lists ports">

<sub><a href="https://github.com/AbuShyedHemel/storage-cleaner/raw/main/docs/deckhand.mp4">Download the full video</a> (1080p, with sound, 9 MB)</sub>

</div>

## Why Deckhand

- **It tells you what is safe.** Caches that rebuild themselves are ticked for you. Anything that might matter sits under *Check first*, unticked, with the reason.
- **It asks first.** Every removal shows what will go and how much space you get. Uninstalled apps and duplicates go to the Trash, so you can put them back.
- **It is private.** No account, no telemetry, no server but the one on your own Mac.
- **It is small and open.** Plain Swift and JavaScript with no packages to install, and you can read all of it.

## A quick look

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/cleanup-dark.png">
  <img src="docs/cleanup.png" width="860" alt="Deckhand's Clean up screen, with safe items ticked and risky items listed separately">
</picture>

</div>

| | |
| :---: | :---: |
| <img src="docs/uninstall.png" alt="Uninstall dialog listing an app and its files"><br>**Uninstall completely.** The app and the files it left in your Library. | <img src="docs/duplicates.png" alt="Duplicate files grouped with their copies"><br>**Find duplicates.** Same content, and one copy always stays. |
| <img src="docs/browse.png" alt="Browse screen with the biggest apps and folders"><br>**See what is big.** Apps, folders and large files, sorted by size. | <img src="docs/ports.png" alt="Ports screen in dark mode with running local servers"><br>**Free a port.** Every local server, with one click to open or stop it. |

<sub>Screenshots and the video use sample data. The desk scenes in the video were made with Google Flow.</sub>

Ports and AI (Claude account switching and AI tool overview) are for developers and can be turned off in Settings. Before version 2.0 the app was called Storage Cleaner.

---

## Contents

- [Features](#features)
  - [Menu bar app](#menu-bar-app)
  - [Storage](#storage)
  - [Ports](#ports)
  - [AI](#ai)
  - [Settings](#settings)
- [Safety](#safety)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Configuration](#configuration)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Troubleshooting](#troubleshooting)
- [Uninstall](#uninstall)
- [License](#license)

---

## Features

### Menu bar app

<img src="docs/panel.png" width="270" align="right" alt="The menu bar panel in dark mode">

- **Free space in the menu bar.** A drive icon shows your available space, refreshed every minute and whenever the panel closes.
- **Glass popover panel.** A compact 440 × 640 panel with native macOS vibrancy, a system font, and automatic light and dark mode.
- **Full window mode.** Open the same interface in a resizable, translucent window. At 720 px and wider it switches to a sidebar layout.
- **Right-click menu.** Open in Window, Open in Browser, Settings, Reload, Show Action Log, and Quit.
- **Menu bar only.** No Dock icon and no entry in the ⌘-Tab app switcher.
- **Self-contained.** The DMG version has Node.js inside. A version you build yourself finds the one you have installed (Homebrew, `/usr/local`, Volta, nvm, or Bun). Either way it starts its own private local server on a random free port.

### Storage

A disk summary at the top shows free and used space, in the same units as Finder and the menu bar. Below it, four tabs:

**Clean up** puts everything that can be cleared in one list, collected from known caches, your project folders and `~/Library`.

- **Safe to clear** is rebuilt or downloaded again when needed. These groups start ticked, except projects active in the last 30 days, which you would have to reinstall.
- **Check first** may hold something you want, such as Docker volumes, simulators or the Trash. It is never ticked for you.
- Open a group to pick single items and see their notes and paths. One button at the bottom clears what is ticked, after a confirmation that lists it all. The result stays on screen, with anything that was skipped and why.

**Apps** lists what is installed, by size, name or how long ago you opened it.

- **Uninstall** moves an app to the Trash together with its files in `~/Library`: settings, data, caches, logs, containers and background items. You see every path first and can untick any of them.
- Files are ticked only when they are named after the app's exact ID or name. Files with a similar name are shown unticked.
- Running apps must be quit first. Apps that come with macOS are not listed. Files outside your home folder, such as `/Library`, are not searched.

**Browse** shows what is using your space.

- **Biggest apps**: the data each app keeps in `~/Library`. Click one to look inside.
- **Folders**: open any folder, sorted by size. The ⋯ menu shows an item in Finder or moves it to the Trash.
- **Large files**: files over 100 MB, 250 MB, 500 MB or 1 GB in your home folder, skipping Library, Trash, `node_modules` and `.git`.

**Duplicates** finds files over 5 MB in your home folder that have exactly the same content.

- Files are compared by size, then a sample, then a hash of the whole file. The oldest copy is listed first, and **Select extra copies** ticks the others.
- One copy always stays. Before moving anything, the app checks that an unchanged copy is still there.
- Skips Library, hidden folders, photo, music and video libraries, build folders, and files that are only in iCloud. Copies made by Finder on the same disk may share their space, so you can get back less than shown.

**Known caches**

| Category | Items |
| --- | --- |
| System & apps | App caches (`~/Library/Caches`), app logs (`~/Library/Logs`), Trash |
| Package managers | Bun, npm, pnpm store, Yarn Berry, Go module cache, uv / pip (`~/.cache`), Gradle, Flutter / Dart pub |
| Editors | VS Code caches, VS Code workspace storage, Cursor caches |
| Xcode & simulators | DerivedData, iOS DeviceSupport, Simulator devices, Archives |
| Docker | Build cache, unused images, stopped containers, unused volumes (cleared through the Docker CLI) |

**Project build folders**

| Folder | Risk | Notes |
| --- | --- | --- |
| `node_modules`, `.next`, `.turbo`, `.nuxt`, `.svelte-kit`, `.parcel-cache` | Safe | Recreated by your next install or build |
| `.dart_tool`, `Pods` | Safe | Run `flutter pub get` or `pod install` again |
| `.venv`, `venv` | Caution | Python virtual environments, which must be recreated |
| `target`, `dist`, `build` | Caution | Build output; confirm it isn't committed source |

### Ports

- Lists every TCP port in a listening state. Type a port, project or process name to filter. Click a row for its PID, folder and command.
- **Your projects** shows dev servers started from a folder in your home. Editors, desktop apps and AI agents that run inside a project folder are listed under **Apps and system** instead.
- Marks ports that are open to your network.
- **Open** a local URL in your browser, or **Stop** the process, with an optional Force quit if it doesn't exit.
- The app's own server is labelled "This app" and cannot be stopped.

### AI

Lists your Claude accounts first, then the other AI tools installed on your Mac with their version and the account each is signed in to. Data left behind by AI tools you have removed is listed with its size and can be moved to the Trash. Only names, emails and plans are read, never tokens or keys.

For **Claude Code** and **Claude Desktop** you can also switch accounts:

- **Saved logins.** Save the current login, add another account, then switch with one click. Rename or remove saved logins at any time.
- **What changes.** The login is swapped. Chats, history, projects and settings are left alone.
- **Local sessions follow you.** Claude Desktop keeps its session list separately for each account, so after a switch the session records are copied into the new account's folder. They are copied, not moved; the newest copy of each wins, and a session you deleted stays deleted. If you signed in to an account yourself, press **Show them here** to bring the sessions over. Scheduled tasks are not copied.
- **Claude Code.** Swaps the `claudeAiOauth` login inside the `Claude Code-credentials` Keychain item (your MCP server tokens in the same item are kept) and the `oauthAccount` entry in `~/.claude.json`. Saved logins are kept in your Keychain, never in a file. Before every switch the account you are leaving is saved again, because tokens rotate. Terminals that are already running may need a restart to pick up the new account.
- **Claude Desktop.** Quits Claude, swaps the cookies database and the three sign-in keys in `config.json`, then reopens it. Nothing is signed out, so every saved login stays valid. Snapshots are Claude's own encrypted data and only work on this Mac.
- **Add account.** Claude Code opens Terminal for `claude auth login`. Claude Desktop reopens on its sign-in screen. Afterwards press **Save login**.
- **Keychain prompt.** The first time, macOS may ask to let Deckhand read `Claude Code-credentials`. Choose Always Allow.

Saved logins live in `~/Library/Application Support/Deckhand/accounts` (or in `Storage Cleaner/accounts` if you used the app before it was renamed). Remove an entry in the app to delete it.

### Settings

Open them from the ⋯ menu, the sidebar or with ⌘,. The most important ones are also on the welcome screen, which appears before the first scan.

- **Open at login**, and a **low space alert** when free space drops below 5, 10, 20 or 50 GB.
- **Show or hide** Ports and AI.
- **Project folders** that Clean up searches for build folders.
- **Full Disk Access** status, with a shortcut to the right place in System Settings. It is optional.

Settings are stored in `~/Library/Application Support/Deckhand/settings.json`.

---

## Safety

Deckhand is built to be safe to click.

- **Risk decides the layout.** Items sit under *Safe to clear* or *Check first*, with a plain-language note. Anything that can hold databases says so in red.
- **Confirmation first.** Every clean-up, Trash and Stop action asks before running.
- **Trash, not delete.** Uninstalled apps, duplicates, items in Browse, and leftovers in AI are moved to the Trash (through Finder when needed), so they can be restored.
- **Protected locations.** Your home folder, its standard folders (Documents, Desktop, Downloads, Pictures, Movies, Music, Applications, Public), and sensitive paths (`~/Library/Application Support`, `Containers`, `Preferences`, `Keychains`, `Mobile Documents`, `~/.ssh`, `~/.gnupg`, `~/.config`) can never be moved to the Trash.
- **App-aware clearing.** Data that belongs to a running app (Docker, VS Code, Claude, and others) is flagged until you quit that app.
- **Scoped actions.** Ports actions only touch what the app itself scanned: listening PIDs and `localhost` URLs.
- **Local only.** The server binds to `127.0.0.1`, rejects any other `Host` header (blocking DNS rebinding), and requires a random per-launch token on every request.
- **Audit log.** Every cleanup action is written with a timestamp to `actions.log`.

---

## Requirements

- macOS 13 Ventura or later (Apple Silicon or Intel)
**To use the DMG:** nothing else. It needs macOS 13.5 or later, because of the Node.js inside.

**To build it yourself:**

- [Node.js](https://nodejs.org) 18 or later, or [Bun](https://bun.sh)
- Xcode Command Line Tools to build the app (`xcode-select --install`)

No npm packages are needed. The server uses only Node's standard library.

---

## Installation

### Download

1. Get the disk image for your Mac from the [latest release](https://github.com/AbuShyedHemel/storage-cleaner/releases/latest): **Apple Silicon** for M1 and later, **Intel** for older Macs. Not sure? Apple menu › About This Mac shows the chip.
2. Open it and drag Deckhand to Applications.
3. Open Deckhand. A drive icon appears in the menu bar.

> **First launch:** because the app is signed ad hoc rather than with a Developer ID, macOS blocks a downloaded copy the first time. Try to open it, then go to System Settings › Privacy & Security and choose **Open Anyway**. On macOS 14 and earlier you can also right-click the app and choose **Open**.

### Build from source

Build and install it with one script:

```bash
git clone https://github.com/AbuShyedHemel/storage-cleaner.git
cd storage-cleaner
./mac-app/build.sh --install
open "/Applications/Deckhand.app"
```

`build.sh` compiles the Swift wrapper, bundles the web files into the app, and signs it ad hoc. Without `--install` it builds `Deckhand.app` in the project folder only.

### Build the disk images

```bash
./mac-app/build.sh --dmg
```

This creates two files in the project folder, `Deckhand <version> (Apple Silicon).dmg` and `Deckhand <version> (Intel).dmg`. Each has the official Node.js build for that chip inside, downloaded once from nodejs.org and checked against a fixed checksum, so nothing else has to be installed. Open the one for your Mac and drag the app to Applications.

---

## Usage

1. Click the drive icon in the menu bar to open the panel.
2. Use the switch at the top to move between **Storage**, **Ports** and **AI**.
3. In Clean up, check what is ticked and press **Clean up** at the bottom.
4. Use **Apps** to uninstall, **Browse** to look inside folders, and **Duplicates** to find files you have twice.
5. For a larger view, open the ⋯ menu and choose **Open in a window**, or right-click the menu bar icon.

| Shortcut | Action |
| --- | --- |
| ⌘1, ⌘2, ⌘3 | Storage, Ports, AI |
| ⌘R | Scan again |
| ⌘F | Jump to the search field in Apps or Ports |
| ⌘, | Settings |
| Esc | Close a menu or dialog |

### Running in a browser instead

The interface also runs without the menu bar app:

```bash
node server.mjs
```

The server prints a private link (with its access token) and opens it in your default browser. You can also double-click `Deckhand.command` in Finder.

---

## Configuration

The server reads these environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `7788` (the app picks a random free port) | Port the local server listens on |
| `TOKEN` | Random per launch | Access token required by the UI and API |
| `PROJECT_ROOTS` | The folders in Settings, at first `~/Documents, ~/Projects, ~/Developer, ~/code, ~/dev, ~/src` | Comma-separated folders searched for projects and build folders. Overrides Settings |
| `APP_DIRS` | `/Applications, ~/Applications` | Comma-separated folders searched for installed apps |
| `LOG_DIR` | Project folder (the app uses `~/Library/Logs/Deckhand`) | Where `actions.log` is written |
| `NO_OPEN` | Unset | Set to `1` to stop the server opening a browser on start |

Example:

```bash
PROJECT_ROOTS="$HOME/work,$HOME/oss" node server.mjs
```

---

## How it works

```
┌─────────────────────────────── Deckhand.app ────────────────────────────────┐
│                                                                             │
│  Swift / AppKit                          Node.js                            │
│  ─────────────                           ─────────────────────────────      │
│  NSStatusItem  ── free space ◀──────┐    server.mjs    storage scans,       │
│  NSPopover / NSWindow                │                  cleanup, Trash      │
│    └─ WKWebView (transparent) ──HTTP─┴──▶ dev.mjs       listening ports     │
│         index.html + ui/            127.0.0.1 ai.mjs    AI tool detection   │
│                                     + token   accounts.mjs  Claude logins   │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **Native shell (`mac-app/main.swift`).** On launch, the app finds Node.js (its own copy first), picks a free port, generates a token, and starts `server.mjs` as a child process. It then loads the UI into a transparent `WKWebView` that sits on top of the popover's native vibrancy, which creates the glass effect. A `WKScriptMessageHandler` lets the page's buttons open the window or browser, refresh, or quit. It also handles what only a Mac app can do: open at login, alerts, and the folder picker. On quit, the app stops the server, and the server stops by itself if the app is gone.
- **Server (`server.mjs`).** A dependency-free Node HTTP server that measures folders with `du`, finds files with `find`, clears or moves items to the Trash, and talks to Docker through its CLI.
- **Uninstaller and duplicates (`apps.mjs`, `duplicates.mjs`).** The page can only ask for paths that the server found itself, and both modules check the files again before moving anything.
- **Settings (`settings.mjs`).** Reads and saves the settings file.
- **Ports module (`dev.mjs`).** Reads listening ports from `lsof` and process details from `ps`.
- **AI modules (`ai.mjs`, `accounts.mjs`).** `ai.mjs` looks for AI apps and command line tools and reads who each is signed in to. `accounts.mjs` saves and switches Claude logins.
- **Interface (`index.html` and `ui/`).** Plain HTML, CSS and JavaScript with no build step or framework. The server puts the `ui/` files into the page each time it loads, so they are never served on their own and everything stays behind the token. Old results stay on screen during a rescan, and ports refresh every 6 seconds while that screen is visible.

---

## Project structure

```
storage-cleaner/
├── server.mjs                 # Local HTTP server: storage scans, cleanup, Trash, security
├── apps.mjs                   # Installed apps, their files, uninstall
├── duplicates.mjs             # Files with the same content
├── settings.mjs               # Saved settings
├── dev.mjs                    # Listening ports
├── ai.mjs                     # Installed AI tools and their accounts
├── accounts.mjs               # Claude account switcher (Code and Desktop) and session copying
├── index.html                 # Page skeleton
├── ui/
│   ├── styles.css             # Design system: colours, type, components
│   ├── core.js                # API calls, data loading, shared components, dialogs, menus
│   ├── cleanup.js             # Storage: Clean up
│   ├── apps.js                # Storage: Apps
│   ├── browse.js              # Storage: Browse
│   ├── duplicates.js          # Storage: Duplicates
│   ├── ports.js               # Ports
│   ├── ai.js                  # AI tools and accounts
│   ├── settings.js            # Settings and the welcome screen
│   └── app.js                 # Navigation, shortcuts, startup
├── Deckhand.command           # Double-click launcher for browser mode
└── mac-app/
    ├── main.swift             # Menu bar app: status item, popover, window, server process
    ├── Info.plist             # Bundle settings (menu bar only, local networking)
    ├── AppIcon.icns           # App icon, drawn by icon.swift
    ├── icon.swift
    └── build.sh               # Compile, bundle, sign, and optionally install or pack a DMG
```

---

## API reference

All endpoints are served on `127.0.0.1` and require the `X-Token` header.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/disk` | Total, used and free disk space |
| `GET` | `/api/cleanables` | Cleanup catalog with sizes |
| `GET` | `/api/projects` | Build folders found in project roots |
| `GET` | `/api/library` | `~/Library` breakdown |
| `GET` | `/api/explore?path=&fresh=1` | Folder contents sorted by size (`fresh=1` skips the cache) |
| `GET` | `/api/large?min=` | Files larger than `min` MB |
| `GET` | `/api/apps` | Installed apps with size and last use |
| `GET` | `/api/apps/files?id=` | Files an app keeps in `~/Library` |
| `POST` | `/api/apps/uninstall` | Move an app and chosen files to the Trash (`{ id, paths }`) |
| `GET` | `/api/duplicates` | Scan for files with the same content |
| `POST` | `/api/duplicates/trash` | Move copies from the last scan to the Trash (`{ paths }`) |
| `GET`, `POST` | `/api/settings` | Read or change settings |
| `POST` | `/api/clear` | Clear catalog items |
| `POST` | `/api/trash` | Move a path to the Trash |
| `POST` | `/api/reveal` | Reveal a path in Finder |
| `GET` | `/api/dev/ports` | Listening TCP ports |
| `POST` | `/api/dev/ports/stop` | Stop the process on a port (`{ pid, force }`) |
| `GET` | `/api/ai` | Installed AI tools, their accounts and leftover data |
| `GET` | `/api/accounts` | Current and saved Claude logins for Code and Desktop (no tokens) |
| `POST` | `/api/accounts/save` | Save the current login (`{ target }`: `code` or `desktop`) |
| `POST` | `/api/accounts/switch` | Switch to a saved login (`{ target, id }`) |
| `POST` | `/api/accounts/sessions` | Show all local sessions in the signed-in Claude Desktop account |
| `POST` | `/api/accounts/add` | Prepare to sign in to another account (`{ target }`) |
| `POST` | `/api/accounts/rename` | Rename a saved login (`{ target, id, label }`) |
| `POST` | `/api/accounts/remove` | Delete a saved login (`{ target, id }`) |
| `POST` | `/api/dev/open` | Open a `localhost` URL in the browser (`{ url }`) |

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| The menu bar icon isn't visible | On MacBooks with a notch, macOS hides icons that don't fit. Quit other menu bar apps, or ⌘-drag icons to rearrange them. |
| The icon shows `!` | The local server stopped. Check `~/Library/Logs/Deckhand/server.log`, then right-click › Reload or relaunch the app. |
| "Node.js was not found" | Install Node.js with `brew install node` or from [nodejs.org](https://nodejs.org), then reopen the app. |
| Some items can't be cleared | macOS protects certain files, and others are in use. Quit the related app and try again. Grant **Full Disk Access** in System Settings › Privacy & Security for deeper scans. |
| Projects are missing | Add their parent folder in Settings › Project folders. |
| An app won't uninstall | Quit it first. For apps installed for all users, Finder asks for your password, and macOS may ask to let Deckhand control Finder. |

---

## Uninstall

```bash
osascript -e 'quit app "Deckhand"'
rm -rf "/Applications/Deckhand.app" "$HOME/Library/Logs/Deckhand"
```

This keeps your settings and saved Claude logins in `~/Library/Application Support/Deckhand`.

---

## License

Released under the [MIT License](LICENSE). © 2026 Abu Shyed Hemel.
