export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? 'brand brand--compact' : 'brand'} aria-label="PaperTeX">
      PaperT<span aria-hidden="true">E</span>X
    </span>
  )
}
