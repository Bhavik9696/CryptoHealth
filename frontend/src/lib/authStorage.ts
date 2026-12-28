import { MONGO_WEB_MODE } from './constants'
// Mongo staging identities are kept in memory, never read from the existing
// Supabase sessionStorage. Refresh signs a Mongo user out locally.
const memory = new Map<string, string>()
export const authStorage = {
  getItem(key: string) { return MONGO_WEB_MODE ? memory.get(key) ?? null : sessionStorage.getItem(key) },
  setItem(key: string, value: string) { if (MONGO_WEB_MODE) memory.set(key,value); else sessionStorage.setItem(key,value) },
  removeItem(key: string) { if (MONGO_WEB_MODE) memory.delete(key); else sessionStorage.removeItem(key) },
}
