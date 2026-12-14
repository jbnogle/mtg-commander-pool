import { InputHTMLAttributes, useRef } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (value: string) => void }

/** A search box with an × that empties it. */
export function SearchInput({ value, onChange, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <span className="searchbox">
      <input {...props} ref={input} value={value} onChange={e => onChange(e.target.value)} />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => { onChange(''); input.current?.focus() }}>✕</button>
      )}
    </span>
  )
}
