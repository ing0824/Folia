# Build Folia Local from source

[English](../README.md) · [简体中文](../README.zh-CN.md)

Folia project · 2026-12-31 · 1.8.0

## Requirements · 构建条件

| Component | What the build uses |
| --- | --- |
| Apple Silicon Mac | Native arm64 Terminal, Xcode Command Line Tools, Swift, Clang, Python 3, Git, zip and unzip |
| [Node.js](https://nodejs.org/dist/v22.22.0/) | Official 22.22.0 Darwin arm64 archive, including npm, headers and LICENSE |
| [MacTeX](https://tug.org/mactex/) | TeX Live, latexmk, SyncTeX, pdfLaTeX, XeLaTeX and LuaLaTeX |
| Examples | geometry, booktabs, xcolor, ctex and Fandol |

TeX Live 2026 was tested. If you already have a working TeX distribution, keep it. The app looks in `/Library/TeX/texbin`. The build script uses the official Node distribution to compile SQLite locally and include the Node license. A standalone Node executable may lack these files.

已有可用的 TeX 环境可以直接复用。应用会检查 `/Library/TeX/texbin`。请使用原生 arm64 终端，避免通过 Rosetta 构建。需要 Node 完整发行包，单独的可执行文件可能没有编译 SQLite 所需的头文件和许可文本。

## Build · 构建

Download the repository source and start in the folder containing `scripts/bootstrap-mac.sh`. The script downloads the official Node archive, checks its SHA-256 against the [published checksum](https://nodejs.org/dist/v22.22.0/SHASUMS256.txt), installs locked packages, compiles the app and runs the sample and offline permission checks. The temporary Node toolchain is removed on exit. The runtime inside the built application stays in place.

请在解压后的源码根目录执行。脚本会核对 Node 归档，按锁文件获取依赖，编译 SQLite，生成本地图标和应用，最后在独立测试库中实际编译中英文样例。退出时仅清理脚本创建的临时工具链。应用保留在当前源码目录下的 build 文件夹内。构建不需要 AI 客户端或订阅。

```sh
bash scripts/bootstrap-mac.sh
open "$(cat build/last-path.txt)"
```

### Existing toolchain · 复用已有工具链

To skip the Node download, set `FOLIA_NODE_ARCHIVE` to the absolute path of the original `node-v22.22.0-darwin-arm64.tar.gz`. Its checksum is still verified. If that exact distribution is already first on your PATH, run the following instead.

如果已经有同版本的完整发行包，请把它的 bin 放到 PATH 最前面，也可直接用下列命令。npm 仍需要公开软件源或完整缓存。

```sh
bash scripts/build-mac.sh
app="$(cat build/last-path.txt)"
node scripts/check.mjs "$app"
node scripts/check-assistant.mjs "$app"
open "$app"
```

To reopen the latest local build, run `open "$(cat build/last-path.txt)"` from the same checkout. The build is signed ad hoc for local use. It has no Developer ID signature or Apple notarization. Leave Gatekeeper enabled. Results may differ between SDK versions.

以后在源码目录执行 `open "$(cat build/last-path.txt)"` 即可重开。构建产物使用本机临时签名，未通过 Apple 公证。请保持 Gatekeeper 开启。尚未验证不同 SDK 能否逐字节复现。

## Verify · 验证

Use the Node binary included in your build for further checks.

```sh
app="$(cat build/last-path.txt)"
codesign --verify --deep --strict --verbose "$app"
"$app/Contents/MacOS/folia-node" scripts/check.mjs "$app" --long
```

The optional long check uses a synthetic LuaLaTeX job with a 123-second pause and a five-minute budget. The check uses a new temporary library on port 20953. Its last line tells you where the files were kept. Do not run two checks simultaneously.

可选长测试使用带 123 秒等待的 LuaLaTeX 示例，编译时限为 5 分钟。测试使用独立临时库，结束时会打印保留位置。不要同时启动两次检查。

The offline assistant check creates its own synthetic library and replaces the provider module in a separate temporary service copy before starting it. This test needs no provider executable, account or network access. To use the optional real connectors later, review [AI setup and data handling](AI.md). The production build includes a local PDFKit text helper and an exclusive file-creation helper.

离线助手检查在临时副本中替换服务商模块，使用随机生成的样稿，既不连接账号也不调用真实模型。正式应用保留真实的可选接口，设置和限制见[助手说明](AI.md)。

## Troubleshooting · 排查问题

- **Wrong architecture or Node version** — Check `uname -m`, `node -v` and `node -p process.arch` in the build shell. 预期分别为 arm64、v22.22.0、arm64。
- **Missing TeX files** — Read the first error in the compile log. Check `kpsewhich ctexart.cls` and `kpsewhich booktabs.sty`. 通过你的 TeX 发行版补齐缺少的宏包，Folia 不会自动安装。
- **Port already in use** — Quit the other instance of Folia Local before switching workspaces. 默认窗口、隔离工作区和检查脚本使用 20951、20952、20953，仅监听本机回环地址。
- **No PDF or wrong root** — Select the intended main file and compiler, then recompile from scratch. 检查入口文件、字体及依赖。遇到循环或持续重试请先点 Stop。
