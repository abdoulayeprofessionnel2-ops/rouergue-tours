import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseKey)

// ─── Storage helpers — remplacent window.storage ──────────────────────────────
// Toutes les données sont stockées dans la table `app_storage` (clé/valeur)
// Les données sont partagées entre tous les utilisateurs (pas de RLS par user)

export async function loadData(key) {
  try {
    const { data, error } = await supabase
      .from('app_storage')
      .select('value')
      .eq('key', key)
      .maybeSingle()
    if (error) throw error
    return data ? JSON.parse(data.value) : null
  } catch (e) {
    console.error('loadData error:', key, e)
    return null
  }
}

export async function saveData(key, value) {
  try {
    const { error } = await supabase
      .from('app_storage')
      .upsert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() })
    if (error) throw error
  } catch (e) {
    console.error('saveData error:', key, e)
  }
}
