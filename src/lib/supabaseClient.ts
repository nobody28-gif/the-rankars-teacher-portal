import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://qqrahjdmcvomzzmcflot.supabase.co'
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_4Y1G4IBhibsRR26gi5OP8Q_QvrmJk8H'

export const supabase = createClient(supabaseUrl, supabaseKey)

