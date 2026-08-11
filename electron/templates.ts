export const chineseMainTex = String.raw`\documentclass[UTF8,a4paper,12pt]{ctexart}
\usepackage{geometry}
\usepackage{graphicx}
\usepackage{amsmath,amssymb}
\usepackage{booktabs}
\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue]{hyperref}
\geometry{left=2.8cm,right=2.8cm,top=2.6cm,bottom=2.6cm}

\title{论文标题}
\author{作者姓名}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
在这里撰写摘要。摘要应简要说明研究背景、方法、主要结果和结论。

\textbf{关键词：} LaTeX；学术写作；PaperTeX
\end{abstract}

\section{引言}
从这里开始撰写论文。你可以使用公式，例如
\begin{equation}
  E = mc^2.
\end{equation}

\section{方法}
描述研究设计、数据和分析方法。

\section{结果}
报告主要研究结果。表~\ref{tab:example} 是一个简单示例。

\begin{table}[htbp]
  \centering
  \caption{示例表格}
  \label{tab:example}
  \begin{tabular}{lcc}
    \toprule
    指标 & 组 A & 组 B \\
    \midrule
    均值 & 12.4 & 13.1 \\
    标准差 & 1.8 & 1.6 \\
    \bottomrule
  \end{tabular}
\end{table}

\section{讨论}
解释结果的意义、局限和未来方向。

\section{结论}
概括本文的主要贡献。

\bibliographystyle{plain}
\bibliography{references}

\end{document}
`

export const englishMainTex = String.raw`\documentclass[a4paper,11pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{graphicx}
\usepackage{amsmath,amssymb}
\usepackage{booktabs}
\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue]{hyperref}

\title{Paper Title}
\author{Author Name}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
Write a concise summary of the background, methods, principal results, and conclusions here.
\end{abstract}

\section{Introduction}
Start writing your paper here. Equations are supported, for example
\begin{equation}
  E = mc^2.
\end{equation}

\section{Methods}
Describe the study design, data, and analysis.

\section{Results}
Report the main findings.

\section{Discussion}
Interpret the results and discuss limitations.

\section{Conclusion}
Summarize the main contribution.

\bibliographystyle{plain}
\bibliography{references}

\end{document}
`

export const referencesBib = `@article{example2026,
  author  = {Author, Alice and Researcher, Bob},
  title   = {An Example Reference},
  journal = {Journal of Examples},
  year    = {2026},
  volume  = {1},
  pages   = {1--10}
}
`
