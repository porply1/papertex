type Template = [name: string, body: string, detail: string]

const environments: Template[] = [
  ['equation', '$1', '编号公式'],
  ['align', '$1 &= $2', '多行公式 · amsmath'],
  ['itemize', '\\item $1', '无序列表'],
  ['enumerate', '\\item $1', '有序列表'],
  ['figure', '\\centering\n\t\\includegraphics[width=\\linewidth]{$1}\n\t\\caption{$2}\n\t\\label{fig:$3}', '插图 · graphicx'],
  ['table', '\\centering\n\t\\caption{$1}\n\t\\label{tab:$2}\n\t\\begin{tabular}{$3}\n\t\t$4\n\t\\end{tabular}', '表格'],
  ['abstract', '$1', '摘要'],
  ['cases', '$1 & $2', '分段函数 · amsmath'],
  ['matrix', '$1 & $2', '矩阵 · amsmath'],
  ['theorem', '$1', '定理 · 需定义 theorem'],
]

function environment([name, body, detail]: Template): Template {
  return [name, '\\begin{' + name + '}\n\t' + body + '\n\\end{' + name + '}$0', detail]
}

const commands: Template[] = [
  ['section', '\\section{$1}$0', '章节'],
  ['subsection', '\\subsection{$1}$0', '二级章节'],
  ['subsubsection', '\\subsubsection{$1}$0', '三级章节'],
  ['chapter', '\\chapter{$1}$0', '章'],
  ['paragraph', '\\paragraph{$1}$0', '段落'],
  ['begin', '\\begin{$1}\n\t$2\n\\end{$1}$0', '环境'],
  ['end', '\\end{$1}$0', '结束环境'],
  ['frac', '\\frac{$1}{$2}$0', '分式'],
  ['sqrt', '\\sqrt{$1}$0', '平方根'],
  ['sum', '\\sum_{$1}^{$2} $0', '求和'],
  ['int', '\\int_{$1}^{$2} $0', '积分'],
  ['textbf', '\\textbf{$1}$0', '粗体'],
  ['textit', '\\textit{$1}$0', '斜体'],
  ['text', '\\text{$1}$0', '数学模式文本'],
  ['emph', '\\emph{$1}$0', '强调'],
  ['cite', '\\cite{$1}$0', '引用文献'],
  ['ref', '\\ref{$1}$0', '交叉引用'],
  ['eqref', '\\eqref{$1}$0', '公式引用 · amsmath'],
  ['label', '\\label{$1}$0', '标签'],
  ['includegraphics', '\\includegraphics[width=\\linewidth]{$1}$0', '插图 · graphicx'],
  ['input', '\\input{$1}$0', '引入文件'],
  ['usepackage', '\\usepackage{$1}$0', '引入宏包'],
  ['documentclass', '\\documentclass{$1}$0', '文档类'],
  ['title', '\\title{$1}$0', '标题'],
  ['author', '\\author{$1}$0', '作者'],
  ['item', '\\item $0', '列表项'],
  ['caption', '\\caption{$1}$0', '图表标题'],
  ['href', '\\href{$1}{$2}$0', '链接 · hyperref'],
  ...environments.map(environment),
]

export function latexCompletions(line: string, column: number) {
  const before = line.slice(0, column - 1)
  const after = line.slice(column - 1)
  // TeX treats pairs of backslashes as line breaks and \% as a literal percent.
  if (/(^|[^\\])(?:\\\\)*%/.test(before) || /^[a-zA-Z@]/.test(after)) return []
  const match = before.match(/(\\+)(begin\{)?([a-zA-Z]*)$/)
  if (!match || match[1].length % 2 === 0) return []
  const prefix = match[3]
  const inBegin = Boolean(match[2])
  const marker = inBegin ? '\\begin{' : '\\'
  const startColumn = column - prefix.length - marker.length
  const endColumn = column + (inBegin && after.startsWith('}') ? 1 : 0)
  const choices = inBegin ? environments.map(environment) : commands
  return choices.filter(([name]) => name.startsWith(prefix)).map(([name, text, detail], index) => ({
    label: inBegin ? marker + name + '}' : marker + name,
    detail,
    insertText: !inBegin && after.startsWith('{') ? '\\' + name : text,
    sortText: String(index).padStart(3, '0'),
    startColumn,
    endColumn,
  }))
}
