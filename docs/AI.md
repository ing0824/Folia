# Optional writing assistant · 可选写作助手

Folia 1.8.0 · Modified by the Folia project on 2026-12-31
[English README](../README.md) · [中文首页](../README.zh-CN.md) · [Security](../SECURITY.md)

Writing, saving, local history, PDF preview and TeX compilation work without a model. **Checking a subscription can contact the selected provider. Sending a question can transmit manuscript text.** The screenshot shows the actual disconnected panel.

![Folia Local with the writing assistant open and no connected account](assets/assistant.png)

## Connect a client

1. Install an official client separately. Use its own sign-in flow with a supported personal subscription. Do not put account data in your manuscript, shell scripts or issues.
2. Open a paper and click the sparkle icon. In **Connect**, choose Codex or Gemini. **Check subscription** starts a provider check. The client must report a compatible account, included quota and eligible models. For Codex, verify automatic reload is off in your own account before checking the consent box and rechecking.
3. When the check succeeds, choose this project, selected files or question-only access. Nothing is preselected. Review or revoke access in the permission row above the conversation.
4. Choose an available model and effort. Inspect **Sources** to see the request. **Enter or the arrow sends immediately**. Shift+Enter adds a line. Type the next draft during generation, or cancel with Esc or the square button. Cancellation cannot recall data already sent.

Folia does not ship a provider executable, request an API key or switch to a credit-based route. The checks are intentionally conservative. If a client changes its protocol, cannot confirm included usage or reports a credit fallback, sending stays blocked. Provider terms, quota and billing are outside Folia's control. The release checks use a test double. Live subscription support is unverified.

### Client discovery

| Client | Local requirements |
| --- | --- |
| Codex | A compatible official Codex CLI with ChatGPT sign-in, the stdio app-server protocol and the execution restrictions used in [officialAI.js](../backend/src/services/officialAI.js). Folia checks the ChatGPT and Codex application bundles and conventional binary directories. |
| Gemini | A compatible Google Antigravity CLI named `agy`. This adapter is experimental. It only accepts the reviewed executable digest in [officialAI.js](../backend/src/services/officialAI.js), an explicit personal Google OAuth plan, positive included quota and explicit confirmation of disabled overages and credits. Other builds remain blocked. |

The [resolver](../backend/src/services/providerPaths.js) checks `/opt/homebrew/bin`, `/usr/local/bin` and `~/.local/bin` in addition to supported app locations. Client files must be executable, owned by the current user or root and not writable by the group or others. Use a trusted absolute override for a nonstandard install. Quit Folia Local first. For example, after building, in a shell where the official command is already on your path:

```sh
app="$(cat build/last-path.txt)"
client="$(command -v codex)" && FOLIA_CODEX_BIN="$client" "$app/Contents/MacOS/FoliaLocal"
```

The equivalent override for `agy` is `FOLIA_AGY_BIN`. Do not point either variable at an executable supplied by a project. The custom `--workspace` mode ignores those overrides. Folia never installs clients for you.

Codex handles its own sign-in in the user's home. The Google adapter uses a dedicated HOME at `~/Library/Application Support/org.folia.localworkbench/GoogleCLI/profile`. Run the trusted client's own interactive sign-in with that temporary HOME if your reviewed build supports it. Folia does not import an existing Google session. See [the local policy](../backend/src/services/providerPolicy.js) for the checks. Do not weaken a check to make a different client pass.

## What is included in a turn?

- The grant is read only, tied to a provider and the actual manuscript root, and expires at app exit. Changing projects or providers does not extend it. A changed root invalidates a stale grant. Revocation stops pending work and invalidates old requests.
- Folia searches approved files locally and follows common input, citation and bibliography references. It can supply nearby error lines, a named file or a range. The model receives the resulting text for that turn and has no general file browser. The retrieval step does not start additional model rounds.
- Try “Read the full text of sections/method.tex”, “Find the source for this citation”, “Use only the selection” or “Explain the compiler errors”. Pattern matching is imperfect. **Sources** shows the actual text, paths and limits. A folder grant can cover new files added beneath that root.
- The index is bounded to 500 entries, eight levels, 1 MiB per text file and 4 MiB of text in total. Routine searches use up to 10 excerpts and roughly 10 KiB. A named full read has about 36 KiB available. Longer files may require explicit line ranges. Attached text and retrieved text share a 40 KiB limit. Messages are capped at 50,000 characters.
- PDFKit can extract text from up to three authorized project PDFs, with an 8 MiB and 32-page limit per PDF. It does not perform OCR. Images, archives and unreadable PDFs can contribute only metadata. Source files can contain private information even when their names look harmless.
- **+** copies selected local files into a dedicated `AI/` directory inside the manuscript. Removing an attachment detaches it from the turn and keeps the saved copy. Up to six items of 12 MiB each can be added. Text attachments over 24 KiB are stored without being attached. Archives remain closed. A marked materials folder is excluded from ordinary project exports and history. An existing unmarked folder is left alone.
- Materials are shared locally between assistants for that project. Sending their content requires the corresponding permission and either selection or an explicit saved-material search. Conversation state is separate. **Last turn** is opt-in. **Save reply to AI/** writes Markdown on demand. The local reply cache is bounded to 50 entries and one hour.
- Use **Paste edit** to compare a replacement before accepting or rejecting it. The optional repair tool only handles a small allowlist of token-level errors. It starts disabled and can create a restore point and recompile. Local automatic application and online verification require separate choices. Check the proposed change before accepting.

## 中文使用说明

本地写作、保存、历史、PDF 和编译都不需要模型。点星光图标，在 **Connect** 中选择服务商。**检查订阅可能联网，主动发送问题可能带上稿件内容。** 首次连接成功后选择当前项目、部分文件或暂不允许。点击聊天顶部权限行可修改或撤销，权限按项目真实目录和服务商隔离，退出应用后失效。撤销不能收回已发送的内容。

- 客户端需另行安装并通过各自的官方方式登录。上表说明查找路径。Codex 使用 ChatGPT 账号。Google 适配器使用独立 HOME，只接受代码中已核对的特定版本及明确的个人订阅和额度字段。无法确认时会停止发送。没有付费 API 回退，也不承诺服务商的费用或可用性。公开版仅用离线替身验证流程。
- 可问“请读 sections/method.tex 全文”“只看当前文件”“只看选区”或“看编译报错”。本地规则按问题提取内容，无法保证理解所有表述。发送前可点 **Sources** 核对原文、行号及截断情况。Enter 直接发送，Shift+Enter 换行。回复过程中可以写下一条，Esc 或小方块取消生成。
- 点击 **+** 复制附件，点击 **AI/** 复用本稿资料。移除标签不会删除已保存的文件。正文、附件、PDF 均有上面列出的限制。PDF 仅提取可读取的文字，不识别扫描件。没有读取的内容不能视为模型已知。切换提供方不会自动转发聊天或已保存的附件。
- 需要改稿时使用 **Paste edit** 对照差异。有限的语法修复默认关闭，自动应用及联网审核须另行选择。请保留独立备份。
