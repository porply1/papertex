import {
  Archive,
  ChevronDown,
  CircleStop,
  Download,
  Moon,
  Play,
  Settings2,
  Sun,
} from 'lucide-react'
import type { CompileEngine, CompileResult, CompilerInfo, FileNode, ProjectInfo } from '../types'
import { Brand } from './Brand'

interface TopbarProps {
  project: ProjectInfo
  texFiles: FileNode[]
  rootDocument: string
  engine: CompileEngine
  compilers: CompilerInfo[]
  theme: 'light' | 'dark'
  compiling: boolean
  result: CompileResult | null
  onOpen: () => void
  onRootChange: (path: string) => void
  onEngineChange: (engine: CompileEngine) => void
  onCompile: () => void
  onStop: () => void
  onSavePdf: () => void
  onExportZip: () => void
  onToggleTheme: () => void
  onCompilerSettings: () => void
}

export function Topbar({
  project,
  texFiles,
  rootDocument,
  engine,
  compilers,
  theme,
  compiling,
  result,
  onOpen,
  onRootChange,
  onEngineChange,
  onCompile,
  onStop,
  onSavePdf,
  onExportZip,
  onToggleTheme,
  onCompilerSettings,
}: TopbarProps) {
  const available = compilers.filter((item) => item.available)
  return (
    <header className="topbar">
      <Brand compact />
      <button className="project-switcher" onClick={onOpen} title={`${project.path}\n点击切换项目`}>
        <strong>{project.name}</strong>
        <ChevronDown size={13} />
      </button>
      <span className="topbar__divider" />
      <label className="topbar-select" title="主文档">
        <span>主文档</span>
        <select aria-label="主文档" value={rootDocument} onChange={(event) => onRootChange(event.target.value)}>
          {texFiles.map((file) => <option value={file.path} key={file.path}>{file.path}</option>)}
        </select>
        <ChevronDown size={12} />
      </label>
      <label className="topbar-select topbar-select--engine" title="编译器">
        <span>编译器</span>
        <select aria-label="编译器" value={engine} onChange={(event) => onEngineChange(event.target.value as CompileEngine)}>
          <option value="auto">自动选择</option>
          {compilers.map((item) => <option key={item.id} value={item.id} disabled={!item.available}>{item.label}{item.available ? '' : item.unavailableReason ? '（缺少 XeLaTeX）' : '（未检测到）'}</option>)}
        </select>
        <ChevronDown size={12} />
      </label>
      {!available.length && <button className="compiler-health" onClick={onCompilerSettings}>检查环境</button>}
      <div className="topbar__spacer" />
      {compiling ? (
        <button className="compile-button compile-button--stop" onClick={onStop}><CircleStop size={16} /> 停止</button>
      ) : (
        <button className="compile-button" title="编译主文档" onClick={onCompile} disabled={!rootDocument}><Play size={14} fill="currentColor" /> 编译</button>
      )}
      <button className="icon-button topbar__icon" onClick={onSavePdf} disabled={!result?.success} title="导出 PDF"><Download size={17} /></button>
      <button className="icon-button topbar__icon" onClick={onExportZip} title="导出项目 ZIP"><Archive size={17} /></button>
      <button className="icon-button topbar__icon" onClick={onToggleTheme} title="切换主题">{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
      <button className="icon-button topbar__icon compiler-settings" onClick={onCompilerSettings} title={available.length ? `编译器设置 · ${available.map((item) => item.label).join(' / ')}` : '编译器设置'}><Settings2 size={17} /></button>
    </header>
  )
}
