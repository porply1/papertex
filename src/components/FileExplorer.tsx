import {
  Archive,
  ChevronDown,
  ChevronRight,
  File,
  FileArchive,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  ImagePlus,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import type { FileNode, ProjectInfo } from '../types'
import { extension } from '../lib/files'

interface FileExplorerProps {
  project: ProjectInfo
  nodes: FileNode[]
  selectedPath: string | null
  expanded: Set<string>
  selectedNode: FileNode | null
  onSelect: (node: FileNode) => void
  onOpen: (node: FileNode) => void
  onToggle: (path: string) => void
  onCreateFile: () => void
  onCreateFolder: () => void
  onImport: () => void
  onRename: () => void
  onDelete: () => void
  onRefresh: () => void
  onExport: () => void
  onRevealProject: () => void
}

function FileTypeIcon({ node, open }: { node: FileNode; open?: boolean }) {
  if (node.kind === 'directory') return open ? <FolderOpen size={16} /> : <Folder size={16} />
  const ext = extension(node.path)
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'pdf'].includes(ext)) return <FileImage size={16} />
  if (['tex', 'sty', 'cls', 'bst'].includes(ext)) return <FileCode2 size={16} />
  if (ext === 'bib') return <FileArchive size={16} />
  if (['txt', 'md'].includes(ext)) return <FileText size={16} />
  return <File size={16} />
}

interface TreeNodeProps {
  node: FileNode
  depth: number
  selectedPath: string | null
  expanded: Set<string>
  onSelect: (node: FileNode) => void
  onOpen: (node: FileNode) => void
  onToggle: (path: string) => void
}

function TreeNode({ node, depth, selectedPath, expanded, onSelect, onOpen, onToggle }: TreeNodeProps) {
  const isExpanded = expanded.has(node.path)
  const isSelected = selectedPath === node.path
  const handleClick = () => {
    onSelect(node)
    if (node.kind === 'directory') onToggle(node.path)
    else onOpen(node)
  }

  return (
    <>
      <button
        type="button"
        className={`tree-row ${isSelected ? 'tree-row--selected' : ''}`}
        style={{ paddingLeft: 9 + depth * 15 }}
        onClick={handleClick}
        title={node.path}
      >
        <span className="tree-row__chevron">
          {node.kind === 'directory' ? isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} /> : null}
        </span>
        <span className={`tree-row__icon tree-row__icon--${node.kind}`}><FileTypeIcon node={node} open={isExpanded} /></span>
        <span className="tree-row__name">{node.name}</span>
        {node.kind === 'file' && typeof node.size === 'number' && node.size > 1024 * 1024 && (
          <span className="tree-row__size">{(node.size / 1024 / 1024).toFixed(1)}m</span>
        )}
      </button>
      {node.kind === 'directory' && isExpanded && node.children?.map((child) => (
        <TreeNode
          key={child.path}
          node={child}
          depth={depth + 1}
          selectedPath={selectedPath}
          expanded={expanded}
          onSelect={onSelect}
          onOpen={onOpen}
          onToggle={onToggle}
        />
      ))}
    </>
  )
}

export function FileExplorer({
  project,
  nodes,
  selectedPath,
  expanded,
  selectedNode,
  onSelect,
  onOpen,
  onToggle,
  onCreateFile,
  onCreateFolder,
  onImport,
  onRename,
  onDelete,
  onRefresh,
  onExport,
  onRevealProject,
}: FileExplorerProps) {
  return (
    <aside className="file-explorer">
      <div className="panel-heading">
        <div>
          <span className="panel-heading__eyebrow">项目</span>
          <strong title={project.path}>{project.name}</strong>
        </div>
        <button className="icon-button" title="在系统文件管理器中显示" onClick={onRevealProject}><FolderSearch size={16} /></button>
      </div>
      <div className="explorer-toolbar">
        <button className="icon-button" title="新建文件" onClick={onCreateFile}><FilePlus2 size={16} /></button>
        <button className="icon-button" title="新建文件夹" onClick={onCreateFolder}><FolderPlus size={16} /></button>
        <button className="icon-button" title="导入图片或文件" onClick={onImport}><ImagePlus size={16} /></button>
        <span className="explorer-toolbar__spacer" />
        <button className="icon-button" title="刷新文件树和已保存的文本 (F5)" onClick={onRefresh}><RefreshCw size={15} /></button>
      </div>
      <div className="file-tree" role="tree">
        {nodes.length ? nodes.map((node) => (
          <TreeNode
            key={node.path}
            node={node}
            depth={0}
            selectedPath={selectedPath}
            expanded={expanded}
            onSelect={onSelect}
            onOpen={onOpen}
            onToggle={onToggle}
          />
        )) : (
          <div className="file-tree__empty"><FilePlus2 size={20} /><span>项目还是空的</span></div>
        )}
      </div>
      <div className="explorer-footer">
        {selectedNode ? (
          <div className="selected-actions">
            <span title={selectedNode.path}>{selectedNode.name}</span>
            <button className="icon-button" title="重命名" onClick={onRename}><Pencil size={14} /></button>
            <button className="icon-button icon-button--danger" title="移到回收站" onClick={onDelete}><Trash2 size={14} /></button>
          </div>
        ) : (
          <button className="explorer-footer__action" onClick={onExport}><Archive size={14} /> 导出项目 ZIP</button>
        )}
      </div>
    </aside>
  )
}
