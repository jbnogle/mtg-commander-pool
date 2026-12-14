export function Stepper({ label, value, less, more }: { label: string; value: number; less?: () => void; more?: () => void }) {
  return (
    <div className="row stepper">
      <span>{label}</span>
      <button aria-label={`${label}: one fewer`} disabled={!less} onClick={less}>−</button>
      <strong>{value}</strong>
      <button aria-label={`${label}: one more`} disabled={!more} onClick={more}>+</button>
    </div>
  )
}
