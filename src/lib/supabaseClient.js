import { createClient } from '@supabase/supabase-js';
import { LOCAL_MODE, SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const supabase = LOCAL_MODE ? null : createClient(SUPABASE_URL, SUPABASE_KEY);
