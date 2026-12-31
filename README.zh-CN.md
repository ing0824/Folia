<p align="center">
  <img src="docs/assets/folia.svg" width="284" alt="Folia">
</p>
<p align="center"><strong>在 Apple 芯片 Mac 上本地写作、编译和校对 LaTeX 论文。</strong></p>
<p align="center">
  <img src="docs/assets/platform.svg" width="416" alt="Apple 芯片 Mac · 已用 TeX Live 2026 测试 · AGPL-3.0-only">
</p>
<p align="center">
  <a href="README.md">English</a> · 简体中文 · <a href="docs/BUILD.md">构建指南</a> · <a href="docs/AI.md">写作助手</a> · <a href="CONTRIBUTING.md">参与贡献</a>
</p>
<p align="center"><sub>Folia Local 1.8.0 · Folia 项目修改版 · 2026-12-31</sub></p>

把可信的论文源码 ZIP 导入 Folia，就可以在本机并排编辑源码和查看 PDF。需要多轮编译的稿件可以单独延长时限。写作无需 Folia 账号或云端编译服务。

## 从书稿库继续写作

输入项目名快速查找，或从最近的稿件继续写作。下方四张缩略页均来自本地编译的 PDF。

![Folia 首页，包含左侧文件夹、搜索框、四张近期稿件缩略页和 Continue 入口](docs/assets/library.png)

## 编译第一篇稿件

**Folia Local 1.8.0** 提供源码构建。请准备原生 arm64 终端、Xcode 命令行工具、Python 3，以及 [MacTeX](https://tug.org/mactex/) 或已有的等效 TeX 环境。具体引擎和宏包请看[构建指南](docs/BUILD.md)。

进入干净的源码目录后运行以下命令。第一条会下载并校验指定版本的 Node.js，按锁文件安装依赖，构建应用并测试两篇示例和离线助手流程。第二条会打开本机构建的应用。

```sh
bash scripts/bootstrap-mac.sh
open "$(cat build/last-path.txt)"
```

1. 点 **Import ZIP or TeX**，选择[中文示例](examples/chinese/main.tex)或[英文示例](examples/english/main.tex)。从 Overleaf 迁移时，在原项目下载源码 ZIP，确认来源可信后导入副本。
2. 文件树里的 **Main** 表示编译主文件。点 **Recompile**，修改一句正文，按 **⌘S** 保存，再次编译即可对照 PDF。
3. 选中源码后点分隔线上的箭头，或按 **Control–Option–J** 跳到 PDF。双击 PDF 文字可以返回源码。重复句子、公式和复杂宏可能只能近似定位。
4. 在 **File** 菜单导出 PDF 或源码 ZIP。压缩包可能包含稿件目录内未使用的文件，分享前请检查内容。

## 日常写作

![Folia Local 用 XeLaTeX 编译中文观测笔记，左侧为文件树，中间为源码，右侧为实际 PDF](docs/assets/editor-zh.png)

| 需要做什么 | 操作 |
| --- | --- |
| 在多个章节间切换 | 项目和源文件各有一行标签。通过全局搜索或文档大纲定位段落。 |
| 延长耗时编译 | 打开 **Recompile ▾ → Time limit**，可选 2、5、10、20 或 30 分钟。点 Stop 可中止当前编译，检查日志后重试。 |
| 更换编译引擎 | 可选 Auto、pdfLaTeX、XeLaTeX 或 LuaLaTeX。字体与宏包来自本机 TeX 环境。 |
| 插入内容 | 在工具栏下方选择公式结构、数学符号、表格行列、项目图片和列表。选中文字后可以直接填入模板。 |
| 添加文件 | 将文件拖到文件树空白处或子文件夹，原件保留。 |
| 找回旧稿 | 在项目历史里对比变更、恢复文件或项目。同时保留独立备份。 |

每个项目默认有 **2 分钟**的引擎执行时间，多轮编译和补跑共用这一时限。保存、排队、记录历史、图片转换及清理可能增加总耗时。遇到缺包或无限循环，建议先处理错误。

<details>
<summary><strong>展开查看符号面板</strong> · 花体、空心字母和其他数学符号</summary>

![符号面板紧贴工具栏展开，保留编辑区域与预览](docs/assets/symbols.png)

</details>

## 围绕当前文稿提问

可选的[写作助手](docs/AI.md)可以在授权范围内定位引用、追踪子文件，或读取指定章节。选择独立安装的客户端，再选择整个当前项目、部分文件或暂不允许。**按 Enter 会直接把问题和匹配的文字发给已连接的服务商。** 可先用 **Sources** 检查实际内容。回复期间，输入框可以继续写下一条草稿。

Codex 和 Antigravity 接口属于实验性功能，需要兼容的官方客户端及可验证的个人订阅设置。随附测试使用离线替身，未验证真实订阅或计费表现。无需启用助手即可完成编辑和编译。

![尚未连接任何服务的写作助手面板](docs/assets/assistant.png)

## 文件与隐私

文稿保存在 `~/Documents/Folia Local` 下的真实文件夹里，历史、构建缓存和设置另存。跨文件夹移动稿件会改变它在磁盘上的位置。macOS 或其他同步工具可能备份“文稿”目录。

公开版面向单人本地写作，不包含云协作、自动更新和内置遥测。主动检查账号或使用 AI 时，会通过外部客户端联系服务商。本地服务仅监听回环地址，每次启动使用独立会话。**只编译可信项目。** TeX 及其辅助程序使用你的本机权限。安全边界和独立工作区的用法见[安全说明](SECURITY.md)。

本机构建使用临时签名，未经过 Apple 公证。请保持 Gatekeeper 开启。复杂稿件建议使用源码模式，其他平台尚未验证。

## 来源与许可

Based on TexOwl by Ripon Chandra Malo and Matily
https://github.com/MatilyLabs/TexOwl

本项目独立维护，与上游作者和 Overleaf 无隶属或背书关系。项目使用 [AGPL-3.0-only](LICENSE)，同时保留 [NOTICE](NOTICE) 中的附加条款，不提供担保。

[修改说明](CHANGES) · [逐文件来源](MODIFICATIONS.tsv) · [第三方材料](THIRD_PARTY.md) · [贡献指南](CONTRIBUTING.md)
