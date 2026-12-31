import { createClient } from '@supabase/supabase-js';

// Usa variáveis de ambiente VITE_ quando configuradas, mantendo a conexão direta
// com o projeto Supabase já fornecido pelo estúdio para funcionar imediatamente.
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://bhymkxsgrghhpqgzqrni.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJoeW1reHNncmdoaHBxZ3pxcm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwMzEyOTYsImV4cCI6MjA5MTYwNzI5Nn0.GuY32wg63pzCz5aZtGUJBXcb9zicwhsJSzH-czX3Ly4';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
