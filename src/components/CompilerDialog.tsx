import { CheckCircle2, CircleHelp, RefreshCw, Terminal, X, XCircle } from 'lucide-react'
import type { CompilerInfo, InitialState } from '../types'

interface CompilerDialogProps {
  open: boolean
  platform: InitialState['platform']
  compilers: CompilerInfo[]
  checking: boolean
  onClose: () => void
  onRefresh: () => void
}

function installCommand(platform: InitialState['platform']): { title: string; command: string; note: string } {
  if (platform === 'win32') {
    return {
      title: 'Windows 推荐方案',
      command: '安装 MiKTeX 或 TeX Live，然后完全退出并重启 PaperTeX',
      note: '中文论文需要确保已安装 ctex 宏包和 XeLaTeX。',
    }
  }
  if (platform === 'darwin') {
    return {
      title: 'macOS 推荐方案',
      command: 'brew install --cask mactex-no-gui',
      note: '安装完成后执行 eval "$(/usr/libexec/path_helper)"，再重启 PaperTeX。',
    }
  }
  return {
    title: 'Linux / WSL 推荐方案',
    command: 'sudo apt install latexmk texlive-xetex texlive-lang-chinese texlive-latex-extra',
    note: '安装完成后重启 PaperTeX。完整 TeX Live 体积较大，但中文模板所需宏包更齐全。',
  }
}

export function CompilerDialog({ open, platform, compilers, checking, onClose, onRefresh }: CompilerDialogProps) {
  if (!open) return null
  const help = installCommand(platform)
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dialog compiler-dialog">
        <button type="button" className="dialog__close icon-button" onClick={onClose} aria-label="关闭"><X size={17} /></button>
        <div className="compiler-dialog__title"><span><Terminal size={22} /></span><div><h2>本地 LaTeX 编译器</h2><p>PaperTeX 只会调用本机程序，论文内容不会上传。</p></div></div>
        <div className="compiler-list">
          {compilers.map((item) => (
            <div className={`compiler-row ${item.available ? 'compiler-row--ready' : ''}`} key={item.id}>
              {item.available ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <div><strong>{item.label}</strong><small>{item.available ? item.version ?? '已安装' : '未检测到'}</small></div>
              <code>{item.id}</code>
            </div>
          ))}
        </div>
        {!compilers.some((item) => item.available) && (
          <div className="install-help">
            <div><CircleHelp size={18} /><strong>{help.title}</strong></div>
            <code>{help.command}</code>
            <p>{help.note}</p>
          </div>
        )}
        <div className="dialog__actions">
          <button className="button button--ghost" onClick={onClose}>关闭</button>
          <button className="button button--primary" onClick={onRefresh} disabled={checking}><RefreshCw className={checking ? 'spin' : ''} size={15} /> {checking ? '检测中…' : '重新检测'}</button>
        </div>
      </div>
    </div>
  )
}
