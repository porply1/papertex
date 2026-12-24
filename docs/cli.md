# PaperTeX CLI

PaperTeX CLI 用本地 TeX 工具链编译论文。它与桌面版共用模板、编译器选择和日志解析，运行时无需 Electron。CLI 读取磁盘上的文件，无法读到桌面编辑器尚未保存的修改。

## 安装

需要 Node.js 22.12 或更高版本。拿到本地开发包后，可在工作目录安装。

```bash
npm install --no-save --ignore-scripts ./papertex-cli-0.1.0-dev.0.tgz
npx --no-install papertex doctor --json
```

如需在任意目录使用 `papertex`，可改用 `npm install -g --ignore-scripts ./papertex-cli-0.1.0-dev.0.tgz`。命令行包没有第三方运行时依赖。编译时仍需安装 TeX 发行版。中文模板推荐 XeLaTeX，需要 ctex 和 booktabs 等宏包。检测到程序不保证所有宏包都已安装。

从源码运行时，在仓库根目录执行 `npm ci --ignore-scripts` 和 `npm run build:electron`，再用 `node bin/papertex.cjs` 替代下文的 `papertex`。修改 TypeScript 后重新构建。使用 `npm run pack:cli` 生成开发包，`npm run test:cli` 运行集成测试。真实 PDF 测试需要 pdfLaTeX。

## 让 Agent 检查一篇论文

```bash
papertex doctor --engine xelatex --json
papertex init "my paper" --template chinese --json
papertex info "my paper" --json
papertex check "my paper" --main main.tex --engine xelatex --json
papertex build "my paper" --main main.tex --engine xelatex --out review.pdf --json
```

已有项目跳过 `init`。只有在用户信任源码和本地编译配置时才编译。TeX 工具链会处理项目提供的指令，临时输出目录不提供系统隔离。不要把私密论文或未脱敏的日志发到外部服务。

| 命令 | 行为 |
| --- | --- |
| `doctor` | 返回各引擎的检测状态和所选引擎。可指定 `--engine` 检查特定引擎。 |
| `init DIR` | 在新目录或空目录创建模板。默认中文，英文用 `--template english`。拒绝覆盖已有项目。 |
| `info [DIR]` | 列出项目中的 TeX 文件，给出候选主文档。不会编译。 |
| `check [DIR]` | 在临时目录编译，返回诊断，不导出 PDF。 |
| `build [DIR]` | 编译成功后导出 PDF。默认以主文档同名保存，指定 `--out` 可另选名称。已有文件需显式传 `--force` 才会替换。 |

目录默认为当前工作目录。`--main` 默认为 `main.tex`。如果入口不同，请将 `info` 返回的候选路径核对后显式传给 `--main`。输入和输出均使用项目内的相对路径，输出目录须已存在。可选引擎为 `auto`、`latexmk`、`xelatex`、`pdflatex`、`tectonic`。默认自动选择。PaperTeX 的 latexmk 需要 XeLaTeX。

## 机器接口

传入 `--json` 时，标准输出是一行 JSON。解析 `schemaVersion`、`ok`、`code` 和进程退出码，避免通过自然语言匹配错误。失败时也要读取标准输出。诊断行号从 1 开始，TeX 未提供定位信息时可能缺少 `file` 或 `line`。没有结构化错误时可能返回末尾 2,000 个字符的 `logTail`。PDF 内容不进入 JSON。

| 退出码 | 含义 | Agent 的处理方式 |
| --- | --- | --- |
| 0 | 成功 | 查看警告。导出时读取 `output`。 |
| 1 | 编译失败 | 优先处理第一条 error，重新 check。重复出现同一错误时停止并报告。 |
| 2 | 参数错误 | 查看 `papertex --help`，修正命令。 |
| 3 | 找不到可用引擎 | 运行 doctor 并报告缺失工具。 |
| 4 | 文件、路径或构建产物错误 | 检查文件名、权限和已有 PDF。未获授权不要添加 `--force`。 |

下面的 Python 示例只检查现有项目，打印第一条编译错误。Agent 可通过自己的文件编辑接口修正源文件，再执行相同命令。

```python
import json
import subprocess

run = subprocess.run(
    ["papertex", "check", ".", "--json"],
    stdout=subprocess.PIPE, encoding="utf-8", check=False,
)
result = json.loads(run.stdout)
if not result["ok"]:
    errors = [d for d in result.get("diagnostics", []) if d["severity"] == "error"]
    print(errors[0] if errors else result["message"])
raise SystemExit(run.returncode)
```
