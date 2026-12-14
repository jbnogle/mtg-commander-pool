import { useState } from 'react'
import { Ctx } from '../App'
import { migrate } from '../model'
import { OLD_BACKUP, isState } from '../store'

export function Settings({ ctx }: { ctx: Ctx }) {
  const { state, update } = ctx
  const [message, setMessage] = useState('')

  const before = localStorage.getItem(OLD_BACKUP)
  const exportFile = (text = JSON.stringify(state), name = new Date().toISOString().slice(0, 10)) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = `commander-pool-${name}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const restore = async (file?: File) => {
    if (!file) return
    try {
      const next = JSON.parse(await file.text())
      if (!isState(next)) throw new Error()
      if (state.decks.length && !confirm(`Replace your ${state.decks.length} deck(s) with the ${next.decks.length} in this backup?`)) return
      update(migrate(next))
      setMessage('Backup restored.')
    } catch {
      setMessage("That file isn't a Commander Pool backup.")
    }
  }

  return (
    <main>
      <h1>Settings</h1>
      <h3>Backup</h3>
      <p className="muted">Your decks are saved only in this browser. Export a backup now and then, or to move them to another device.</p>
      <button className="primary" onClick={() => exportFile()}>Export backup</button>
      {before && (
        <p>
          <button onClick={() => exportFile(before, 'before-redesign')}>Export the copy from before the redesign</button>
        </p>
      )}
      <label>Restore from a backup
        <input type="file" accept=".json,application/json" onChange={e => void restore(e.target.files?.[0])} />
      </label>
      {message && <p>{message}</p>}
      <h3>Basic lands</h3>
      <label className="check">
        <input type="checkbox" checked={state.basicsOwned} onChange={e => update({ ...state, basicsOwned: e.target.checked })} />
        <span>I always have enough basic lands</span>
      </label>
      <h3>Decks</h3>
      {state.decks.map(d => (
        <div className="line" key={d.id}>
          <span>{d.name}</span>
          <button className="danger" onClick={() => {
            if (confirm(`Delete “${d.name}”? Your owned cards stay in your collection.`)) {
              update({ ...state, decks: state.decks.filter(x => x.id !== d.id) })
            }
          }}>Delete</button>
        </div>
      ))}
      <p className="muted small">Card data and images from Scryfall. Unofficial fan project, not affiliated with or endorsed by Wizards of the Coast.</p>
    </main>
  )
}
