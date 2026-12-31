# Contributing to Folia

Folia project · 2026-12-31

English and Chinese reports are welcome. 欢迎用中文或英文提交问题和改进建议。

## Reproduce a problem

Start with one of the [examples](examples). Reduce the problem to a small, synthetic document. Include your system version, chip, TeX distribution, compiler, main file, reproduction steps and the first useful error. Explain what you expected to see.

Please remove author names, private paths, account details and unpublished text from logs and images. For security concerns, read [SECURITY.md](SECURITY.md) before opening an issue.

## Change the code

| Directory | Responsibility |
| --- | --- |
| `frontend/src` | React workspace, CodeMirror integrations and PDF preview |
| `backend/src` | Local service, project files, history, compilation and SyncTeX |
| `shared` | Types of supported files, limits and LaTeX language data |
| `mac` | AppKit and WebKit host, icon rendering and directory moves |
| `scripts` | Build, third-party notices and packaged checks |

1. Follow the [build guide](docs/BUILD.md) in a separate checkout. Keep personal documents outside the checkout.
2. Add a regression case where possible. After installing dependencies, run `npm --prefix frontend test` and `npm --prefix backend test` with the documented Node version.
3. Rebuild with `bash scripts/build-mac.sh` or repeat the bootstrap. Verify the packaged flow with `app="$(cat build/last-path.txt)"` and `"$app/Contents/MacOS/folia-node" scripts/check.mjs "$app"`.
4. Run scripts/check-assistant.mjs with the same bundled node and app argument. Do not run checks against a real account. For editor changes, check keyboard focus, unsaved indicators, file switching and a narrow window. For filesystem changes, test collisions, missing folders and symlinks. Never point tests at an existing library.
5. Keep the change small. Explain the user-visible effect, how you tested it and what remains unverified.

## Before submitting

Keep [LICENSE](LICENSE), [NOTICE](NOTICE), the README credits and the About attribution intact. Mark modified files with the change and date. Update [CHANGES](CHANGES) and [MODIFICATIONS.tsv](MODIFICATIONS.tsv). Include attribution and license information for new dependencies, images or examples in [THIRD_PARTY.md](THIRD_PARTY.md). Submit only work you can contribute under these terms.

Do not commit built applications, project libraries, diagnostic dumps, credentials or TeX output. Keep all network use explicit. Do not relax quota, revocation, attachment or workspace boundaries to make a provider appear connected. Avoid adding a background service or a paid CI dependency.

## 中文提示

优先提交可独立复现的最小示例。附上系统版本、编译引擎和第一条相关错误。请先移除论文正文、作者信息、个人路径和凭据。修改后请重新构建并检查导入、编译、定位、保存和导出。保留原作者署名及许可，标明改动日期与材料来源。
