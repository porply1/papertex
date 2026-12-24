import { app, Menu } from 'electron'
import { stopCompilation } from './lib/compiler'
import type { MenuAction } from '../shared/contracts'

export function createApplicationMenu(sendMenuAction: (action: MenuAction) => void): void {
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              { role: 'services' as const },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const },
            ],
          },
        ]
      : []),
    {
      label: '文件',
      submenu: [
        { label: '新建论文项目…', accelerator: 'CmdOrCtrl+Shift+N', click: () => sendMenuAction('new-project') },
        { label: '打开论文项目…', accelerator: 'CmdOrCtrl+O', click: () => sendMenuAction('open-project') },
        { type: 'separator' },
        { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => sendMenuAction('save') },
        { label: '导出 PDF…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenuAction('save-pdf') },
        { type: 'separator' },
        ...(isMac ? [] : [{ role: 'quit' as const, label: '退出' }]),
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '编译',
      submenu: [
        { label: '编译论文', accelerator: 'CmdOrCtrl+Enter', click: () => sendMenuAction('compile') },
        { label: '停止编译', accelerator: 'CmdOrCtrl+.', click: () => stopCompilation() },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '刷新项目文件', accelerator: 'F5', click: () => sendMenuAction('refresh') },
        { label: '切换深浅主题', accelerator: 'CmdOrCtrl+Shift+L', click: () => sendMenuAction('toggle-theme') },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
