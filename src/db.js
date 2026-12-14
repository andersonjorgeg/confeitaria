// Todo o acesso aos dados fica neste arquivo.
// Para trocar por Supabase no futuro, só este arquivo precisa mudar.
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'

const SCHEMA = `
create table if not exists clients(id integer primary key autoincrement, nome text not null, telefone text, obs text);
create table if not exists orders(id integer primary key autoincrement, client_id integer, entrega text not null, descricao text, sabor text, tamanho text, valor real default 0, sinal real default 0, status text default 'pedido', obs text);
create table if not exists expenses(id integer primary key autoincrement, data text not null, descricao text not null, valor real not null, categoria text);
create table if not exists recipes(id integer primary key autoincrement, nome text not null, maoobra real default 0, margem real default 100, itens text default '[]');
`

let SQL, db
const listeners = new Set()
export const notify = () => listeners.forEach((f) => f())
export const onChange = (f) => {
  listeners.add(f)
  return () => listeners.delete(f)
}

// Armazenamento no IndexedDB do navegador
const idb = () =>
  new Promise((res, rej) => {
    const r = indexedDB.open('atelie', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
const idbGet = async () => {
  const d = await idb()
  return new Promise((res, rej) => {
    const r = d.transaction('kv').objectStore('kv').get('db')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
const idbSet = async (v) => {
  const d = await idb()
  return new Promise((res, rej) => {
    const t = d.transaction('kv', 'readwrite')
    t.objectStore('kv').put(v, 'db')
    t.oncomplete = res
    t.onerror = () => rej(t.error)
  })
}

export async function openDb() {
  SQL = await initSqlJs({ locateFile: () => wasmUrl })
  db = new SQL.Database(await idbGet())
  db.run(SCHEMA)
  // pede ao navegador para não apagar os dados sozinho
  navigator.storage?.persist?.()
}

const save = () => idbSet(db.export()).catch((e) => alert('Não consegui salvar: ' + e.message))

export function q(sql, p = []) {
  const s = db.prepare(sql)
  s.bind(p)
  const out = []
  while (s.step()) out.push(s.getAsObject())
  s.free()
  return out
}

export function run(sql, p = []) {
  db.run(sql, p)
  save()
  notify()
}

export const lastId = () => q('select last_insert_rowid() id')[0].id

export const exportBlob = () => new Blob([db.export()], { type: 'application/x-sqlite3' })

export async function importFile(file) {
  const next = new SQL.Database(new Uint8Array(await file.arrayBuffer()))
  next.exec('select count(*) from sqlite_master') // falha se não for um SQLite
  db = next
  db.run(SCHEMA)
  await save()
  notify()
}
