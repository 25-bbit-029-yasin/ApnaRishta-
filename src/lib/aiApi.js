import { LOCAL_MODE } from './config.js';
import { supabase } from './supabaseClient.js';
import { AI_DEFAULTS, judge, testAi, adminChat, listModels } from './gemini.js';

const KEY = 'apna_rishta_ai_v1'; // local test mode only
const read = () => { try { return { ...AI_DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return AI_DEFAULTS; } };
const merge = (s) => ({ ...read(), ...s, key: s.key || read().key || '' });
const safe = ({ key, ...s }) => ({ ...s, hasKey: Boolean(key) });

async function post(body, jwt, wait = 10000) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(jwt && { Authorization: `Bearer ${jwt}` }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(wait),
    });
    return await res.json();
  } catch {
    return { error: 'The server could not be reached.' };
  }
}

export async function loadAi(token) {
  return LOCAL_MODE ? safe(read()) : post({ action: 'get', token });
}
export async function saveAi(token, settings) {
  if (!LOCAL_MODE) return post({ action: 'save', token, settings });
  const next = merge(settings);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return { error: 'Settings could not be saved.' }; }
  return safe(next);
}
export async function tryAi(token, settings, question) {
  return LOCAL_MODE ? testAi(merge(settings), question) : post({ action: 'test', token, settings, question });
}
export async function aiBlocks(text, recent) {
  if (LOCAL_MODE) return judge(read(), text, recent);
  const { data } = await supabase.auth.getSession();
  const result = await post({ action: 'check', text, recent }, data.session?.access_token);
  return result.block === true;
}

export async function chatAi(token, history, activity) {
  if (!LOCAL_MODE) return post({ action: 'chat', token, history, activity }, null, 35000);
  const result = await adminChat(read(), history, activity);
  if (result.rules) localStorage.setItem(KEY, JSON.stringify({ ...read(), instructions: result.rules }));
  return result;
}
export async function loadModels(token) {
  return LOCAL_MODE ? listModels(read()) : post({ action: 'models', token });
}
export const adminAlerts = (token, dismiss) => post({ action: 'alerts', token, dismiss });
export async function reportAttempt(text, toId) {
  if (LOCAL_MODE) return;
  const { data } = await supabase.auth.getSession();
  await post({ action: 'report', text, toId }, data.session?.access_token);
}
