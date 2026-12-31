<p align="center">
  <img src="docs/assets/folia.svg" width="284" alt="Folia">
</p>
<p align="center"><strong>A local LaTeX editor for Apple Silicon Macs.</strong></p>
<p align="center">
  <img src="docs/assets/platform.svg" width="416" alt="macOS on Apple Silicon · TeX Live 2026 tested · AGPL-3.0-only">
</p>
<p align="center">
  English · <a href="README.zh-CN.md">简体中文</a> · <a href="docs/BUILD.md">Build guide</a> · <a href="docs/AI.md">Writing assistant</a> · <a href="CONTRIBUTING.md">Contribute</a>
</p>
<p align="center"><sub>Folia Local 1.8.0 · Modified by the Folia project, 2026-12-31</sub></p>

Open a trusted project ZIP, edit the source beside its PDF, and compile with the TeX installation on your Mac. If a paper needs several passes, set a longer time limit for that project. No Folia account or hosted compiler is required.

## Your manuscript library

Search by project name or pick up where you left off. The four previews below come from locally compiled PDFs.

![Folia project library showing folders, search, four paper previews and the Continue shortcut](docs/assets/library.png)

## Start with one paper

**Folia Local 1.8.0** builds from source. You need a native arm64 terminal, Xcode Command Line Tools, Python 3 and [MacTeX](https://tug.org/mactex/) or an equivalent TeX installation. The [build guide](docs/BUILD.md) lists the required engines and packages.

From a clean source checkout, run the following commands. The first downloads and verifies a pinned Node.js archive, installs locked dependencies, builds the app and runs local checks, including both example papers and an offline assistant test. The second opens the resulting local build.

```sh
bash scripts/bootstrap-mac.sh
open "$(cat build/last-path.txt)"
```

1. Choose **Import ZIP or TeX** and open [the English example](examples/english/main.tex) or [the Chinese example](examples/chinese/main.tex). For an Overleaf project, download its source ZIP and import a trusted copy.
2. Check the **Main** badge in the file tree. Select **Recompile**. Change a sentence, press **⌘S**, and compile again.
3. Select source text and use the arrow at the divider, or press **Control–Option–J**. Double-click PDF text to return to the source. Repeated phrases, equations and macros can give approximate positions.
4. Use **File** to export the PDF or source ZIP. Check the contents before sharing. The ZIP can include unused files in the manuscript folder.

## While you write

![Folia Local showing the source, outline, chart and compiled PDF of A tide in six readings](docs/assets/editor.png)

| Task | In Folia |
| --- | --- |
| Work across chapters | Keep projects and files in separate tab rows. Search the project or jump through its outline. |
| Adjust a slow build | Open **Recompile ▾ → Time limit**. Choose 2, 5, 10, 20 or 30 minutes. Stop, inspect the log and retry when needed. |
| Change engines | Use Auto or choose pdfLaTeX, XeLaTeX or LuaLaTeX. Fonts and packages come from your TeX installation. |
| Insert LaTeX | Choose an equation, symbol, table size, project image or list from the toolbar. Select text first to use it in a template. |
| Add files | Drop files onto a folder or the empty file tree. The originals stay in place. |
| Recover an earlier draft | Use local project history to compare changes and restore a file or project. Keep an independent backup. |

The default engine budget is **two minutes**. All engine passes and retries share it. Saving, queueing, history, figure preparation and cleanup can add time. A missing package or an infinite loop calls for a fix before raising the limit.

<details>
<summary><strong>See the symbol palette</strong> · calligraphic letters, blackboard bold and more</summary>

![The symbol palette opens below the toolbar](docs/assets/symbols.png)

</details>

## Ask about the current manuscript

The optional [writing assistant](docs/AI.md) can look up a citation, trace an input file or read a section you name. Choose an installed client and grant read-only access to the current project, specific files or no files. **Enter sends your question and matching text directly to the connected provider.** Use **Sources** to inspect the request first. You can write your next draft while the reply arrives.

The connectors require compatible official Codex or Antigravity clients and verified subscription settings. They are experimental. The included checks use an offline test double. Live subscription and billing behavior remain unverified. All editing and compilation features work with the assistant disconnected.

![The optional writing assistant in its disconnected state](docs/assets/assistant.png)

## Where your work lives

Manuscripts are ordinary folders under `~/Documents/Folia Local`. The app keeps history, cached builds and settings separately. Moving a manuscript between folders moves its directory on disk. macOS or a sync provider may also back up Documents.

Folia Local is single-user software. It has no cloud collaboration, automatic updates or built-in telemetry. Optional account checks and AI requests use external clients. A per-launch session protects a loopback-only service. **Compile only trusted projects.** TeX and related tools run with your local permissions. See [Security](SECURITY.md) for the boundaries and a separate workspace option.

This build is signed locally and has no Apple notarization. Keep Gatekeeper enabled. Use source mode for complex documents. Other platforms are untested.

## Origins and license

Based on TexOwl by Ripon Chandra Malo and Matily
https://github.com/MatilyLabs/TexOwl

Folia is unaffiliated with the upstream authors and Overleaf. Distributed under [AGPL-3.0-only](LICENSE) with the additional terms in [NOTICE](NOTICE), without warranty.

[Changes](CHANGES) · [File provenance](MODIFICATIONS.tsv) · [Third-party materials](THIRD_PARTY.md) · [Contribution guide](CONTRIBUTING.md)
