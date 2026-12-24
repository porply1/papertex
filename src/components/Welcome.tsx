import { useState } from 'react'
import { ChevronRight, FileText, FolderOpen, Moon, Settings2, Sun } from 'lucide-react'
import type { CompilerInfo } from '../types'
import { Brand } from './Brand'

type Template = 'chinese' | 'english'

interface WelcomeProps {
  compilers: CompilerInfo[]
  theme: 'light' | 'dark'
  modifier: string
  onOpen: () => void
  onCompilerSettings: () => void
  onToggleTheme: () => void
  onCreate: (template: Template) => void
}

function TemplatePreview({ template }: { template: Template }) {
  const zh = template === 'chinese'
  return (
    <article className="sample" lang={zh ? 'zh-CN' : 'en'} aria-label="模板预览">
      <header>
        <h2>{zh ? '论文标题' : 'Paper Title'}</h2>
        {zh ? '作者姓名' : 'Author Name'}
      </header>
      <section>
        <strong>{zh ? '摘要' : 'Abstract'}</strong>
        <p>{zh ? '在这里撰写摘要。摘要应简要说明研究背景、方法、主要结果和结论。' : 'Write a concise summary of the background, methods, principal results, and conclusions here.'}</p>
      </section>
      <h3>1　{zh ? '引言' : 'Introduction'}</h3>
      <p>{zh ? '从这里开始撰写论文。你可以使用公式，例如' : 'Start writing your paper here. Equations are supported, for example'}</p>
      <div className="sample__math"><i>E</i> = <i>mc</i><sup>2</sup>.<span>(1)</span></div>
      <h3>2　{zh ? '方法' : 'Methods'}</h3>
      <p>{zh ? '描述研究设计、数据和分析方法。' : 'Describe the study design, data, and analysis.'}</p>
      <h3>3　{zh ? '结果' : 'Results'}</h3>
      <p>{zh ? '报告主要研究结果。' : 'Report the main findings.'}</p>
      <footer>1</footer>
    </article>
  )
}

export function Welcome({ compilers, modifier, theme, onToggleTheme, onOpen, onCreate, onCompilerSettings }: WelcomeProps) {
  const [preview, setPreview] = useState<Template>('chinese')
  const engine = compilers.find((item) => item.available)
  return (
    <main className="welcome">
      <div className="start-panel">
        <div className="start-menu">
          <h1><Brand /></h1>
          <button className="start-open" onClick={onOpen}>
            <FolderOpen size={18} /> 打开项目… <kbd>{modifier} O</kbd>
          </button>
          <h2>新建项目</h2>
          {(['chinese', 'english'] as const).map((template) => (
            <button
              className="template-choice"
              key={template}
              onFocus={() => setPreview(template)}
              onMouseEnter={() => setPreview(template)}
              onClick={() => onCreate(template)}
            >
              <FileText size={17} />
              {template === 'chinese' ? '新建中文论文' : '新建英文论文'}
              <small>{template === 'chinese' ? 'ctexart' : 'article'}</small>
              <ChevronRight size={14} />
            </button>
          ))}
          <div className="start-settings">
            <button onClick={onCompilerSettings} aria-haspopup="dialog" title="检查环境" aria-label="检查编译环境">
              <Settings2 size={16} />{engine?.label ?? '检查编译环境'}
            </button>
            <button onClick={onToggleTheme} title="切换主题">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
        <figure className="template-sample">
          <TemplatePreview template={preview} />
          <figcaption>{preview === 'chinese' ? '中文论文' : '英文论文'}模板预览</figcaption>
        </figure>
      </div>
    </main>
  )
}
