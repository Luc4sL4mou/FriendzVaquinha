import { SUPABASE_URL, SUPABASE_ANON_KEY, NOME_SITE } from './config.js';

// Sessão só na aba: outros sites do mesmo github.io não herdam o login depois que ela fecha.
Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); // logins antigos
export const sb = SUPABASE_URL ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: sessionStorage } }) : null;
export const $ = s => document.querySelector(s);
export const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataHora = s => new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export const nomeMes = k => { const [y, m] = k.split('-'); return new Date(Date.UTC(y, m - 1, 15)).toLocaleString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

// Cria elementos sem innerHTML: texto vindo de usuários nunca vira HTML.
export function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos.flat().filter(f => f != null));
  return e;
}
export const linha = (...celulas) => el('tr', {}, celulas.map(c => el('td', {}, c)));

document.querySelectorAll('.nome-site').forEach(n => { n.textContent = NOME_SITE; });
