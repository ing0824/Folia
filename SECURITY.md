# Security and privacy

Folia project · 2026-12-31

## Reporting

Do not put sensitive details, real papers or private logs in a public issue. If private vulnerability reporting is enabled on the repository, use **Security → Report a vulnerability**. Otherwise, request a private contact channel from the maintainers without disclosing the vulnerability. Use a minimal synthetic example and identify the source revision you tested.

## Local boundaries

- Treat a TeX document and its build files as code. Review projects before compiling them, including imported ZIPs. Path checks and restricted shell escape are useful safeguards but do not provide a security sandbox. TeX, Git and utilities can run with your user privileges.
- Folia Local uses a local Node service. HTTP and WebSocket connections are bound to `127.0.0.1` and require a new session at each launch. Do not forward these ports, expose the service publicly or copy session values into a bug report.
- Source folders default to `~/Documents/Folia Local`. The native application uses `~/Library/Application Support/org.folia.localworkbench` for local state including builds and history. History and recovery data can retain earlier versions of text. macOS, backups, cloud folders and third-party tools have their own data policies.
- Contents of the manuscript folder may be included in ZIP exports even when the document does not reference them. Keep private notes, credentials and unrelated files elsewhere.
- Building uses external package registries unless you supply an archive and a complete cache. The app has no hosted compiler. The optional writing assistant can invoke external clients. Keep Gatekeeper and other system protections enabled. The local build has an ad hoc signature. No notarized installer is provided.

## Optional AI

**A connected model is an external recipient.** Read [the data and client guide](docs/AI.md) before enabling it. Connection checks can contact a provider. Sending a question may include source text, selected material, matched references, diagnostics or PDF text. Pressing Enter sends directly. Review Sources first for sensitive work.

The chosen client handles its own account, configuration and network activity. Never point executable overrides at an untrusted file. A custom workspace separates data but does not sandbox arbitrary third-party executables. No client binary or sign-in session is bundled.

Local retrieval excludes hidden files, links, recognized credential patterns and common build artifacts. It cannot detect all private information. Access follows the selected scope and project root during the current app session. Revoking access cannot undo any prior disclosure. Saved materials and generated Markdown may remain on disk under a managed AI/ folder. That marked folder is excluded from normal source exports and project history. Back it up separately if you need it.

## Isolated workspace

Quit existing Folia Local instances first. From a source checkout with a completed build, run the following commands.

```sh
app="$(cat build/last-path.txt)"
workspace="$(mktemp -d)"
echo "$workspace"
open "$app" --args --workspace "$workspace"
```

This creates separate Library and State folders and uses nonpersistent web preferences. Use temporary files only. A separate workspace does not restrict TeX to that directory. Use port 20951 for the default instance, 20952 for a custom workspace and 20953 for one check process at a time.

## 中文摘要

请勿在公开问题中披露漏洞细节、论文或未脱敏日志。如仓库已启用私密报告，请通过 Security 页面提交。否则请先向维护者索取私密联系方式。

使用助手前先看[数据说明](docs/AI.md)。连接检查可能联网，按回车会将问题和授权范围内的相关内容发送给服务商。请先检查 Sources，敏感文稿可完全离线编辑。撤销无法收回已发内容。

请把 TeX 项目视作可执行代码，只编译可信来源。本机历史可能保留旧稿，导出 ZIP 可能包含项目内未引用的文件。上面的独立工作区用于分开管理测试数据，不能限制 TeX 访问系统资源。默认服务只监听本机，请不要转发端口。
