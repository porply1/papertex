import { BookOpenText, FilePlus2, FolderOpen, Laptop, ShieldCheck, Sparkles } from 'lucide-react'
import type { CompilerInfo } from '../types'
import { Brand } from './Brand'

interface WelcomeProps {
  compilers: CompilerInfo[]
  loading: boolean
  onOpen: () => void
  onCompilerSettings: () => void
  onCreate: (template: 'chinese' | 'english') => void
}

export function Welcome({ compilers, loading, onOpen, onCreate, onCompilerSettings }: WelcomeProps) {
  const hasXeLaTeX = compilers.some((item) => item.id === 'xelatex' && item.available)
  const hasCompiler = compilers.some((item) => item.available)
  return (
    <main className="welcome">
      <div className="welcome__glow welcome__glow--one" />
      <div className="welcome__glow welcome__glow--two" />
      <section className="welcome__card">
        <Brand />
        <div className="welcome__hero">
          <div className="welcome__eyebrow">
            <Laptop size={15} /> 本地优先的桌面 LaTeX 编辑器
          </div>
          <h1>让论文写作，回到内容本身。</h1>
          <p>项目留在你的电脑上。编辑、编译、预览在同一个独立窗口中完成。</p>
        </div>

        <div className="welcome__actions">
          <button className="welcome-action welcome-action--primary" onClick={onOpen} disabled={loading}>
            <span className="welcome-action__icon"><FolderOpen size={22} /></span>
            <span><strong>打开本地项目</strong><small>选择已有的 LaTeX 文件夹</small></span>
          </button>
          <button className="welcome-action" onClick={() => onCreate('chinese')} disabled={loading}>
            <span className="welcome-action__icon"><FilePlus2 size={22} /></span>
            <span><strong>新建中文论文</strong><small>使用 ctexart 与 XeLaTeX</small></span>
          </button>
          <button className="welcome-action" onClick={() => onCreate('english')} disabled={loading}>
            <span className="welcome-action__icon"><BookOpenText size={22} /></span>
            <span><strong>新建英文论文</strong><small>使用标准 article 模板</small></span>
          </button>
        </div>

        <div className="welcome__footer">
          <div><ShieldCheck size={16} /><span>文件只保存在本机</span></div>
          <div><Sparkles size={16} /><span>自动保存与实时诊断</span></div>
          <button
            type="button"
            className={`compiler-pill ${hasXeLaTeX ? 'compiler-pill--ready' : ''}`}
            onClick={onCompilerSettings}
            aria-haspopup="dialog"
          >
            <span className="compiler-pill__dot" />
            {hasXeLaTeX ? '已检测到 XeLaTeX' : hasCompiler ? '未检测到 XeLaTeX' : '未检测到编译器'}
            <strong>检查环境</strong>
          </button>
        </div>
      </section>
    </main>
  )
}
