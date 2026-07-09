// ============================================================
//  config.js — Supabase credentials + shared client instance
//  Imported by ALL modules — no circular deps possible here
// ============================================================

export const SUPABASE_URL  = 'https://conlflvrxlrisbknhgjt.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvbmxmbHZyeGxyaXNia25oZ2p0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1NDI5NzgsImV4cCI6MjA5OTExODk3OH0.zqyzrLfMtOjLq1JckjF0Y8xALZ4i7CQSyc5OE7DUN4k';

// Create the shared Supabase client here.
// window.supabase is set by the CDN <script> tag before any ES module runs.
const { createClient } = supabase;
export const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
