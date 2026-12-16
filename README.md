# Divoom AstroToo watchface visual editor

## Downloads

**Download an installer; no development tools are required.**

| Platform | Installer |
| --- | --- |
| Windows 64-bit | [Download Windows installer (.exe)](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_AstroToo/releases/download/desktop-test-20261216-v0.1.8/AstroToo-Watchface-Editor-0.1.8-win-x64-setup.exe) |
| Mac — Apple silicon | [Download Mac Apple silicon installer (.dmg)](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_AstroToo/releases/download/desktop-test-20261216-v0.1.8/AstroToo-Watchface-Editor-0.1.8-mac-arm64.dmg) |
| Mac — Intel | [Download Mac Intel installer (.dmg)](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_AstroToo/releases/download/desktop-test-20261216-v0.1.8/AstroToo-Watchface-Editor-0.1.8-mac-x64.dmg) |

All installers include 16 offline templates and their resources. Build 27 is a test version. Windows is unsigned and macOS uses ad hoc signing without notarization.

[Release notes and all downloads](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_AstroToo/releases/tag/desktop-test-20261216-v0.1.8)

PC watchface editor for **AstroToo** devices (**480×480** logical canvas). Forked from [divoom-watchface-visual-editor_v2](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_v2).

Vite + ES modules: application source lives under `src/`, large static assets under `public/`, and build output under `dist/`. The build uses relative asset URLs so the desktop app can load the bundled resources.

## Desktop installer

Windows users can install the self-contained `AstroToo-Watchface-Editor-*-win-x64-setup.exe`. The installer includes Electron, the editor, fonts, and templates; users do not need Node.js, Python, Vite, or a separate browser. Online sync and device operations still need network access and compatible device firmware. Downloaded fonts and templates are stored in the application's user-data directory and survive reinstalling or upgrading the app.

The Windows setup wizard lets users choose whether to install for the current user or all users and select the installation folder.

To build on Windows, run `npm ci` and `npm run desktop:make:win`; the installer is written to `out-desktop/`. On macOS, run `npm ci` and `npm run desktop:make:mac -- --arm64` or `--x64` to build the matching DMG. Developers can run `npm run desktop:start` for a local desktop preview. Public Windows and macOS releases are built by `.github/workflows/desktop-release.yml` and require signing credentials; local builds without credentials are unsigned.

The macOS DMG contains the same multilingual app for Chinese and English users; the interface follows the system language on first launch and can be changed in the app. See the [English desktop packaging guide](docs/DESKTOP_PACKAGING.en.md) or [Chinese desktop packaging guide](docs/DESKTOP_PACKAGING.zh.md) for installation, test signing, and build details.

## Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite to preview source changes.

## Watchface upload and review

The editor can create a watchface on a selected AstroToo, update its device configuration, upload it privately or submit it for public review, and show its current server status in **My designs**. Status is matched by the selected device's `DeviceId` and that design's `ClockId`. The default APP cover is a 500×500 JPG. Custom JPGs and WebPs (including animations) are center-cropped to a square and downscaled proportionally to at most 500×500. The editor generates a separate 60×60 JPG from the rendered watchface. The device background stays separate.

For usage, protocol details, and the `Status` meanings, see [Watchface upload and review](docs/WATCHFACE_SHARE.en.md) or the [Chinese guide](docs/WATCHFACE_SHARE.md). The feature needs device firmware with `SupportsClockShare` and `SupportsSeparateClockPreviews`, plus the proxy routes provided by the desktop app or the Vite development server.

## AI / LLM authoring

To generate watchface JSON with external AI tools using **this repo’s font IDs and `disp` enum**, see **`docs/AI_WATCHFACE_GUIDE.md`**.

**`npm run build`** automatically runs **`npm run gen:ai-docs`** first (via npm `prebuild`), refreshing **`docs/generated/ai-font-catalog.json`** and **`docs/generated/disp-catalog.json`**. You can still run `npm run gen:ai-docs` alone during development without building.

## Directory layout


| Path                             | Purpose                                                                 |
| -------------------------------- | ----------------------------------------------------------------------- |
| `src/main.js`                    | Entry point                                                             |
| `src/editor/app.js`              | Editor logic                                                            |
| `src/i18n/`                      | Translations                                                            |
| `public/font/`                   | Fonts and `font_info.cfg`                                               |
| `public/template/`               | Templates                                                               |
| `public/examples/`               | Sample JSON                                                             |
| `docs/FIRMWARE_REFERENCE.md`     | Divoom firmware source path & LAN protocol map (template/font sync)    |
| `docs/AI_WATCHFACE_GUIDE.md`     | AI-friendly catalogs & schema pointers                                  |
| `docs/generated/`                | Regenerated by `npm run gen:ai-docs` (font + disp JSON for LLMs)       |
| `scripts/gen-ai-docs.mjs`        | Builds `docs/generated/*` from `font_info.cfg` + `app.js`             |


## Related repository

- **This repo (AstroToo 480×480):** [https://github.com/DivoomDevelop/divoom-watchface-visual-editor_AstroToo](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_AstroToo)
- **Upstream (Frame 800×1280 v2):** [https://github.com/DivoomDevelop/divoom-watchface-visual-editor_v2](https://github.com/DivoomDevelop/divoom-watchface-visual-editor_v2)
