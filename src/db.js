// Todo o acesso aos dados fica neste arquivo (Supabase).
// Os dados ficam em memória depois do login; cada gravação vai ao servidor e recarrega.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const configured = Boolean(url && key)
export const sb = configured ? createClient(url, key) : null

export const data = { clients: [], orders: [], expenses: [], recipes: [], menu_items: [], ingredientes: [], preparos: [] }
// tabelas novas: se ainda não existem no banco, o resto do app continua funcionando
const OPCIONAIS = new Set(['menu_items', 'ingredientes', 'preparos'])
const TABLES = Object.keys(data)

const listeners = new Set()
const notify = () => listeners.forEach((f) => f())
export const onChange = (f) => {
  listeners.add(f)
  return () => listeners.delete(f)
}

export async function load() {
  const rs = await Promise.all(TABLES.map((t) => sb.from(t).select('*')))
  rs.forEach((r, i) => {
    if (r.error) {
      if (OPCIONAIS.has(TABLES[i])) return void (data[TABLES[i]] = [])
      throw r.error
    }
    data[TABLES[i]] = r.data
  })
  notify()
}

export function clear() {
  TABLES.forEach((t) => (data[t] = []))
  notify()
}

const falha = (e) => alert('Não foi possível concluir: ' + e.message)

// Insere (sem id) ou atualiza (com id). Devolve a linha salva, ou null se falhou.
export async function save(table, row) {
  const { id, ...rest } = row
  const r = id
    ? await sb.from(table).update(rest).eq('id', id).select().single()
    : await sb.from(table).insert(rest).select().single()
  if (r.error) return falha(r.error), null
  await load()
  return r.data
}

export async function saveMany(table, rows) {
  const r = await sb.from(table).insert(rows).select()
  if (r.error) return falha(r.error), false
  await load()
  return r.data
}

export async function remove(table, id) {
  const r = await sb.from(table).delete().eq('id', id)
  if (r.error) return falha(r.error), false
  await load()
  return true
}

export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password })
export const signOut = () => sb.auth.signOut()

export const exportBlob = () =>
  new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
