% BoshPlus exam paper class: a faithful, typeset copy of an examination paper, with BoshPlus branding.
% Options: gceol | gceal | hnd | bts (the examination level shown in the header). Compile with XeLaTeX (French, Unicode).
% The watermark (the official logo, pre-faded) and the footer are added on every page by this class.
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{boshplus-exam}[2026/10/28 BoshPlus exam paper]

\newcommand\bp@level{}
\DeclareOption{gceol}{\renewcommand\bp@level{GCE Ordinary Level}}
\DeclareOption{gceal}{\renewcommand\bp@level{GCE Advanced Level}}
\DeclareOption{hnd}{\renewcommand\bp@level{Higher National Diploma (HND)}}
\DeclareOption{bts}{\renewcommand\bp@level{Brevet de Technicien Supérieur (BTS)}}
\ProcessOptions\relax
\LoadClass[11pt,a4paper]{article}

\RequirePackage[a4paper,top=18mm,bottom=24mm,left=20mm,right=20mm,footskip=12mm]{geometry}
\RequirePackage{fontspec}
\RequirePackage{amsmath,amssymb}
\RequirePackage{graphicx}
\RequirePackage{xcolor}
\RequirePackage{fancyhdr}
\RequirePackage{enumitem}
\RequirePackage{array,tabularx}

\definecolor{bpfoot}{rgb}{0.38,0.38,0.42}
\definecolor{bpline}{rgb}{0.82,0.82,0.86}

% ---------------------------------------------------------------- branding
% \bpwatermark{file}: a page-wide square with the logo already faded and turned (paperworker/brand.py), centred, behind the text.
\newcommand\bp@mark{}
\newcommand\bpwatermark[1]{\renewcommand\bp@mark{#1}}
% (LaTeX's own shipout hook: no extra package. Its origin is the top-left corner of the page.)
\AddToHook{shipout/background}{%
  \ifx\bp@mark\empty\else
    \put(0.5\paperwidth,-0.5\paperheight){\makebox(0,0){\includegraphics[width=\paperwidth]{\bp@mark}}}%
  \fi}
% "Page X of Y": Y is the page of a label set at the very end.
\AtEndDocument{\label{bp@lastpage}}

\pagestyle{fancy}
\fancyhf{}
\renewcommand\headrulewidth{0pt}
\renewcommand\footrule{{\color{bpline}\hrule height 0.5pt}\vspace{2pt}}
\lfoot{\color{bpfoot}\fontsize{7.5}{9}\selectfont BoshPlus | Smart Exam Preparation}
\rfoot{\color{bpfoot}\fontsize{7.5}{9}\selectfont Page \thepage\ of \pageref{bp@lastpage}}
\fancypagestyle{plain}{\fancyhf{}\lfoot{\color{bpfoot}\fontsize{7.5}{9}\selectfont BoshPlus | Smart Exam Preparation}\rfoot{\color{bpfoot}\fontsize{7.5}{9}\selectfont Page \thepage\ of \pageref{bp@lastpage}}}

% ---------------------------------------------------------------- the paper
% \paperinfo{authority}{subject}{year and session}{paper identifier}{duration}{total marks}
\newcommand\paperinfo[6]{%
  \begin{center}
    {\small #1\par}\vspace{2pt}
    {\large\bfseries \bp@level\par}\vspace{2pt}
    {\Large\bfseries #2\par}\vspace{2pt}
    {#3\ifx\relax#4\relax\else\ \textbullet\ #4\fi\par}\vspace{2pt}
    {\small\ifx\relax#5\relax\else Duration: #5\fi\ifx\relax#6\relax\else\quad Total: #6 marks\fi\par}
  \end{center}
  \vspace{4pt}\hrule\vspace{8pt}}
% Original instructions, word for word.
\newenvironment{instructions}{\par\noindent\textbf{Instructions}\begin{itemize}[leftmargin=1.5em,itemsep=1pt]}{\end{itemize}\vspace{6pt}}
\newcommand\examsection[2]{\par\vspace{10pt}\noindent{\bfseries #1}\hfill{\bfseries #2}\par\vspace{4pt}}
% \question{label}{marks as printed}{text}
\newcommand\question[3]{\par\vspace{6pt}\noindent\hangindent=1.8em\hangafter=1\makebox[1.8em][l]{\bfseries #1}#3\ifx\relax#2\relax\else\hfill\mbox{\textbf{#2}}\fi\par}
\newcommand\subpart[3]{\par\vspace{3pt}\noindent\hspace*{1.8em}\hangindent=3.6em\hangafter=1\makebox[1.8em][l]{#1}#3\ifx\relax#2\relax\else\hfill\mbox{#2}\fi\par}
\newcommand\option[2]{\par\noindent\hspace*{3.6em}\makebox[1.8em][l]{#1}#2\par}
\newcommand\sourcenote[1]{\par\vfill\noindent{\color{bpfoot}\footnotesize #1}\par}
