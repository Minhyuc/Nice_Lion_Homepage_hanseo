import { createClient } from '@supabase/supabase-js';

const url = process.env.REACT_APP_SUPABASE_URL?.trim();
const key = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY?.trim();

export const useSupabaseApplications = Boolean(url || key);
export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: false, detectSessionInUrl: false } })
  : null;

export const applicationParts = ['디자인', '백엔드', '프론트엔드'];
