// Preencha depois de criar o projeto no Supabase (Project Settings > API).
// A chave "anon" é pública por design: quem protege os dados são as regras (RLS) do schema.sql.
export const SUPABASE_URL = 'https://poaxnyrwzcfzboifqivu.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_duC8ZIMCcVrh1RmT-orhyA_kntIUJyE';

export const NOME_SITE = 'Friendz';

// Dados do Pix (vão dentro do QR Code; não aparecem escritos na página).
// A cidade é obrigatória no padrão Pix, mas os bancos não a conferem.
export const PIX = { chave: '96dbe88e-e07f-4662-8458-5651a256813b', nome: 'Vinicius Alves de Souza', cidade: 'Brasil' };

// Fatura da hospedagem: vence dia 5 às 23h (bloqueio) e o save é apagado no dia 11.
export const FATURA = { valor: 50, venceDia: 5, venceHora: 23, apagaDia: 11, inicio: '2026-12' };
