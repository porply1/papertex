export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'brand--compact' : ''}`} aria-label="PaperTeX">
      <span className="brand__mark" aria-hidden="true">
        <svg viewBox="0 0 36 36" role="img">
          <path d="M8 5.5h13.5L28 12v18.5H8z" className="brand__paper" />
          <path d="M21.5 5.5V12H28" className="brand__fold" />
          <path d="M12 25.5c7.1.2 10.7-3.4 11.5-10.3-6.9-.1-10.8 3.3-11.5 10.3Z" className="brand__leaf" />
          <path d="M13.2 26c2.2-3.5 5.1-6.1 9.1-8" className="brand__vein" />
        </svg>
      </span>
      {!compact && (
        <span className="brand__words">
          <strong>PaperTeX</strong>
          <small>论文工坊</small>
        </span>
      )}
    </div>
  )
}
