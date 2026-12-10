# Friendz: vaquinha de servidor de Project Zomboid

Site para um grupo de amigos pagar a hospedagem do servidor: **Pix sem taxa**, ranking com pódio, controle da fatura e transparência dos pagamentos. Custo de hospedagem e banco: **R$ 0**.

**▶ [Acessar o site](https://luc4sl4mou.github.io/FriendzVaquinha/)** · [Baixar (releases)](https://github.com/Luc4sL4mou/FriendzVaquinha/releases/latest)

![Visão geral](docs/gifs/visao-geral.gif)

> Os GIFs usam dados, nomes e comprovante **fictícios**.

## Como doar

![Como doar](docs/gifs/como-doar.gif)

## Como esconder dados do comprovante

![Como tarjar o comprovante](docs/gifs/como-tarjar.gif)

## Área dos admins

![Área dos admins](docs/gifs/area-admin.gif)

## Funcionalidades

- QR Code e "copia e cola" do Pix gerados no navegador (padrão BR Code, com CRC16), sem intermediário
- Doação auto-declarada com comprovante; admins podem recusar
- Pódio e ranking somando doações por apelido
- Contagem regressiva da fatura: vencimento (dia 5, 23h) e exclusão do save (dia 11)
- Pagamento da hospedagem registrado pelo admin, com comprovante público, descontado do saldo
- Censura de dados sensíveis no próprio navegador (OCR), com tarja manual por arrasto
- Layout responsivo em três colunas

## Segurança

- Nomes reais e comprovantes de doação visíveis só para admins (Row Level Security no Postgres)
- Freio automático contra abuso, sem aprovação manual
- Bibliotecas copiadas em versão fixa, Content-Security-Policy, sessão de admin por aba e bloqueio de iframe
- A censura automática é uma ajuda, não uma garantia: **confira a prévia antes de enviar**

## Tecnologias

HTML, CSS e JavaScript puros · [Supabase](https://supabase.com) (Postgres, Auth, Storage) · GitHub Pages · Tesseract.js · pdf.js · qrcode-generator

## Como montar o seu

1. Crie um projeto grátis no Supabase.
2. **SQL Editor**: rode `supabase/schema.sql` (os arquivos `migracao-*.sql` são só para bancos antigos) e cadastre os admins: `insert into admins (email) values ('admin@exemplo.com');`
3. **Authentication > Users > Add user**: um usuário por admin, com senha forte e **Auto Confirm User**.
4. Em **Authentication > Sign In / Providers**, desligue *Allow new users to sign up*.
5. Em `js/config.js`, preencha URL e chave publicável do Supabase, os dados do Pix e a fatura. Troque também o endereço do Supabase na Content-Security-Policy de `index.html` e `admin.html`.
6. No GitHub: Settings > Pages > branch `main`, pasta `/`.

## Testes

```
npm test
```
Cobre o código Pix (CRC conferido com o exemplo do manual do Banco Central), os prazos da fatura, a soma do ranking e as regras de censura. Plano em [docs/QUALIDADE.md](docs/QUALIDADE.md).

## Banco sempre ativo

`.github/workflows/manter-acordado.yml` consulta o Supabase uma vez por dia, para o plano gratuito não pausar o projeto. Se a consulta falhar, o GitHub avisa por e-mail.
