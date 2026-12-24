# 为 PaperTeX 贡献代码

感谢你愿意参与 PaperTeX。提交改动前，请先搜索已有 Issue，较大的功能建议先创建 Issue 说明目标和设计。

## 本地开发

环境要求：Node.js 22.12 或更高版本，以及 npm。

```bash
npm install
npm run dev
```

提交 Pull Request 前请运行：

```bash
npm run build
```

编辑器、保存或窗口生命周期的改动可以运行 `npm run test:desktop`。测试在临时目录和独立的 Electron 用户配置下启动桌面版，需要正常安装 Electron。无图形界面的 Linux 环境可使用 `xvfb-run -a npm run test:desktop`。命令行改动可运行 `npm run test:cli`。

请保持一次提交只解决一个清晰的问题，并在 Pull Request 中说明改动内容和验证方法。界面改动建议附上截图。

## 报告问题

请提供操作系统、PaperTeX 版本、LaTeX 发行版、复现步骤和相关日志。请勿在 Issue 中粘贴私密论文内容、访问令牌或其他敏感信息。
