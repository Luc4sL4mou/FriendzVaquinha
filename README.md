# Friendz: vaquinha do servidor

Site estático (GitHub Pages) para organizar a vaquinha de um servidor de Project Zomboid, sem nenhuma taxa:

- Doação por **Pix direto** (QR Code gerado no navegador, sem intermediário)
- Doação **auto-declarada** com comprovante; os admins podem recusar declarações falsas
- **Ranking**, histórico de doações, saldo, faturas em aberto e contagem regressiva até o bloqueio (dia 5, 23h) e a exclusão do save (dia 11)
- Admins registram o pagamento da fatura com comprovante, que fica **público**; comprovantes de doação são **só dos admins**
- **Censura automática** dos comprovantes (CPF, agência, conta, chave, telefone, e-mail) feita no navegador com OCR, antes do envio: o arquivo original nunca sai do computador

Stack: HTML + JS puro, [Supabase](https://supabase.com) (banco, login e arquivos, plano gratuito), Tesseract.js (OCR), pdf.js, qrcode-generator. Plano de qualidade em [docs/QUALIDADE.md](docs/QUALIDADE.md).

## Como colocar no ar

1. Crie um projeto grátis no Supabase.
2. **SQL Editor**: rode `supabase/schema.sql`. Depois cadastre os admins:
   `insert into admins (email) values ('admin@exemplo.com');`
3. **Authentication > Users > Add user**: crie um usuário para cada e-mail de admin, com uma senha forte e **Auto Confirm User** marcado. É com essa senha que se entra na área dos admins.
4. Em **Authentication > Sign In / Providers**, desligue *Allow new users to sign up*.
5. Preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY` em `js/config.js` (Project Settings > API). A chave anon é pública por design; a proteção vem das regras do banco.
6. No GitHub: Settings > Pages > Deploy from branch `main`, pasta `/`.

## Testes

```
npm test
```
Cobre o código Pix (CRC conferido contra o exemplo do manual do Banco Central), os prazos da fatura e as regras de censura.
