# PaperTeX

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

PaperTeX 是一个开源、本地优先的 LaTeX 桌面论文编辑器，当前重点支持 Windows。它使用 Electron 提供独立桌面窗口，项目文件保存在用户选择的本地文件夹中；React、Monaco Editor 和 PDF.js 都随应用打包，不需要打开网页，也不会把论文上传到服务器。

## 命令行与 Agent

命令行在终端中直接运行，无需启动 Electron。开发分支需要 Node.js 22.12 或更高版本。已发布的 v0.1.0 桌面安装包不包含 CLI。

```bash
npm ci --ignore-scripts
npm run build:electron
node bin/papertex.cjs doctor --json
node bin/papertex.cjs init demo --template english --json
node bin/papertex.cjs check demo --json
node bin/papertex.cjs build demo --out paper.pdf --json
```

Agent 可以读取 `diagnostics` 定位文件和行号，修复后重复执行 `check`。只有 `build` 导出 PDF。详见 [CLI 安装和自动化指南](docs/cli.md)。

## Windows 使用

发布版本可从 [GitHub Releases](https://github.com/porply1/papertex/releases) 下载。也可以在 Windows 源码目录中执行 `npm run dist:win` 自行构建，生成物位于 `release/`：

- `PaperTeX-Setup-0.1.0-x64.exe`：带安装目录、桌面快捷方式和开始菜单选项的安装版。
- `PaperTeX-Portable-0.1.0-x64.exe`：无需安装，双击即可运行的便携版。

当前构建没有商业代码签名证书，因此 Windows SmartScreen 可能在首次运行时显示“未知发布者”。这不影响程序功能；正式分发前建议使用受信任的代码签名证书签名。

## 已实现功能

- 三栏论文工作区：项目树、LaTeX 编辑器、PDF/日志预览
- 新建中文或英文论文项目、打开已有本地项目
- 文件与文件夹的新建、重命名、回收站删除、附件导入
- 多标签编辑、650 ms 防抖自动保存、手动保存快捷键
- 离线 LaTeX/BibTeX 高亮、命令片段补全、搜索替换
- 自动检测 `latexmk`、XeLaTeX、pdfLaTeX 和 Tectonic
- 编译超时、手动停止、禁用 shell escape
- LaTeX 错误与警告解析，点击诊断跳转到源码行
- PDF.js 多页预览、自动适应栏宽、手动缩放、翻页和 PDF 导出
- 项目 ZIP 导出、图片预览、深浅主题、可拖动分栏
- 原生桌面菜单及快捷键

## 开发运行

需要 Node.js 22.12 或更高版本。

```bash
git clone https://github.com/porply1/papertex.git
cd papertex
npm install
npm run dev
```

`npm run dev` 会打开 Electron 桌面窗口。Vite 仅作为开发期的本地资源服务器，不是最终用户访问的网页；生产版直接加载打包在应用内的文件。

## LaTeX 环境

PaperTeX 不上传论文，也不调用在线编译 API，因此需要安装一个本地 LaTeX 发行版。

Ubuntu / Debian / WSL：

```bash
sudo apt install latexmk texlive-xetex texlive-lang-chinese texlive-latex-extra
```

Windows 可以安装 MiKTeX 或 TeX Live；macOS 可以安装 MacTeX。安装后完全退出并重新打开 PaperTeX，再点击工具栏右侧的「编译器设置」重新检测。使用 MiKTeX 时，PaperTeX 会在编译命令中启用缺失宏包的自动安装，避免后台编译被确认窗口卡住。

中文模板使用 `ctexart`，推荐 XeLaTeX。点击欢迎页左下角的编译器名称或「检查编译环境」，可以查看编译器和安装提示。PaperTeX 使用 `latexmk -xelatex`，因此只有同时检测到 XeLaTeX 才会使用 latexmk。自动选择依次尝试 latexmk、XeLaTeX、pdfLaTeX、Tectonic 中第一个可用选项。检测到可执行程序并不代表模板依赖的所有宏包均已安装。

## 测试与构建

```bash
npm test            # 单元测试
npm run test:cli    # 构建并测试命令行
npm run pack:cli    # 在 release/ 生成独立 CLI 压缩包
npm run typecheck   # 前端与 Electron 类型检查
npm run build       # 完整生产构建
npm run pack        # 当前平台的未封装桌面目录
npm run dist        # 当前平台的安装包 / AppImage
```

生成物放在 `release/` 中。Windows 安装包通常应在 Windows 环境构建，macOS DMG 应在 macOS 环境构建。

## 和 Agent 一起编辑同一份论文

1. 先在桌面按 `Ctrl+S` 或 `Cmd+S`，等状态栏显示已保存，再让 Agent 修改项目文件。
2. Agent 完成后按 `F5` 或点击文件树的刷新按钮。PaperTeX 会更新文件树并重新读取没有本地修改的文本标签页。正在编辑的内容会保留。
3. 如果保存前检测到磁盘内容也变了，默认取消保存。磁盘文件和窗口里的草稿都会保留。选择「备份磁盘版本并保存」后，PaperTeX 会先在文件旁创建带时间戳的 `.bak` 副本，再写入草稿。需要手动合并时，请先把草稿复制到其他文件。
4. 正常关窗或退出会先等待待保存内容写入。如果保存失败，默认返回编辑器，可复制草稿或重试保存。

保存前的内容比较无法锁定其他程序的写入。请尽量避免同时改写同一文件。强制结束进程或断电时，尚未写入的修改仍可能丢失。

## 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 打开项目 | `Ctrl/Cmd + O` |
| 新建项目 | `Ctrl/Cmd + Shift + N` |
| 保存全部 | `Ctrl/Cmd + S` |
| 补全 LaTeX 命令或跳到下一个参数 | `Tab` |
| 返回上一个参数 | `Shift + Tab` |
| 编译论文 | `Ctrl/Cmd + Enter` |
| 停止编译 | `Ctrl/Cmd + .` |
| 导出 PDF | `Ctrl/Cmd + Shift + S` |
| 刷新文件树和已保存的文本 | `F5` |

在 `.tex` 文件里输入 `\sec` 后按 `Tab`，会插入 `\section{}` 并将光标放进花括号。输入 `\frac` 后按 `Tab`，可依次填写分子和分母。输入 `\begin{equ` 后按 `Tab`，会补齐整个 `equation` 环境。补全在本地运行。

## 安全边界

Electron 渲染器启用了上下文隔离和沙箱，并关闭 Node.js 集成。文件操作通过逐项定义的 preload API 执行；主进程会验证所有相对路径、阻止项目目录穿越和外部符号链接。编译器以参数数组启动，不经过系统 shell，并默认禁用 LaTeX shell escape。

安全漏洞请按 [安全政策](SECURITY.md) 私密报告。

## 参与贡献

欢迎提交 Issue 和 Pull Request。开始前请阅读 [贡献指南](CONTRIBUTING.md)。

## 许可证

PaperTeX 使用 [MIT 许可证](LICENSE) 开源。
