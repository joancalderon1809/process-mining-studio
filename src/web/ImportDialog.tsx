import { useEffect, useRef, useState } from 'react'
import { guessColumns, parseCsv } from '../core/csv'
import { readLog, type Columns, type EventLog, type ReadResult } from '../core/log'
import { count } from './format'

const FIELDS: { key: keyof Columns; name: string; help: string }[] = [
  { key: 'caseId', name: 'Caso', help: 'El número de pedido, ticket o expediente' },
  { key: 'activity', name: 'Actividad', help: 'Qué se hizo' },
  { key: 'time', name: 'Fecha y hora', help: 'Cuándo se hizo' },
  { key: 'resource', name: 'Persona', help: 'Quién lo hizo (opcional)' },
]

export function ImportDialog({ onClose, onLoad }: { onClose: () => void; onLoad: (name: string, log: EventLog) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, setFile] = useState<{ name: string; table: string[][] } | null>(null)
  const [columns, setColumns] = useState<Columns>({ caseId: 0, activity: 1, time: 2, resource: null })
  const [error, setError] = useState('')
  useEffect(() => dialog.current!.showModal(), [])

  const read = async (selected?: File) => {
    if (!selected) return
    setError('')
    const buffer = await selected.arrayBuffer()
    let text: string
    // Excel en Windows suele guardar en Windows-1252; si no es UTF-8 válido, se lee así.
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { text = new TextDecoder('windows-1252').decode(buffer) }
    const table = parseCsv(text)
    if (table.length < 2 || table[0].length < 3) return setError('El archivo necesita una cabecera y al menos tres columnas: caso, actividad y fecha.')
    setColumns(guessColumns(table[0]))
    setFile({ name: selected.name.replace(/\.\w+$/, ''), table })
  }
  const result: ReadResult | null = file && readLog(file.table, columns)
  return (
    <dialog ref={dialog} onClose={onClose}>
      <h2>Abrir tu registro</h2>
      <p>Un archivo CSV con una fila por cada paso realizado. Se procesa en este navegador y no se envía a ningún lugar.</p>
      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void read(e.dataTransfer.files[0]) }}>
        <input type="file" accept=".csv,.txt,.tsv" onChange={(e) => void read(e.target.files?.[0])} />
        <b>{file ? file.name : 'Elegir archivo'}</b><span>{file ? `${count(file.table.length - 1)} filas` : 'o arrástralo aquí'}</span>
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      {file && result && (
        <>
          <div className="mapping">
            {FIELDS.map(({ key, name, help }) => (
              <label key={key}><b>{name}</b><small>{help}</small>
                <select value={columns[key] ?? ''} onChange={(e) => setColumns({ ...columns, [key]: e.target.value === '' ? null : Number(e.target.value) })}>
                  {key === 'resource' && <option value="">No tengo</option>}
                  {file.table[0].map((header, i) => <option key={i} value={i}>{header || `Columna ${i + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <p>{count(result.log.cases.length)} casos y {count(result.log.activities.length)} actividades.{result.rejected.length > 0 && ` No se pueden usar ${count(result.rejected.length)} filas; la primera es la ${result.rejected[0].line}: ${result.rejected[0].reason.toLowerCase()}.`}</p>
          {result.log.activities.length > 60 && <p role="alert" className="error">Hay demasiadas actividades distintas para un mapa legible. Revisa si elegiste bien la columna.</p>}
        </>
      )}
      <div className="actions">
        <button className="button" onClick={() => dialog.current!.close()}>Cancelar</button>
        <button className="button main" disabled={!result || result.log.cases.length === 0 || result.log.activities.length > 60} onClick={() => { onLoad(file!.name, result!.log); dialog.current!.close() }}>Analizar</button>
      </div>
    </dialog>
  )
}
