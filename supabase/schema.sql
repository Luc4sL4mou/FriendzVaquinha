-- Rode uma vez no Supabase: SQL Editor > New query > colar tudo > Run.
-- Depois cadastre os admins (fora do git, para não publicar e-mails):
--   insert into admins (email) values ('email-do-admin@exemplo.com');

create table admins (email text primary key);
alter table admins enable row level security; -- sem políticas: só is_admin() lê

create function is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from admins where email = auth.jwt() ->> 'email') $$;

-- Doações auto-declaradas: contam no ranking até um admin recusar.
create table doacoes (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  valor int not null check (valor between 1 and 10000),
  nome text not null check (char_length(nome) between 3 and 60 and nome ~ '\S+\s+\S+'),
  apelido text check (char_length(apelido) between 1 and 30),
  comprovante text not null check (comprovante ~ '^\d{4}-\d{2}/[0-9a-f-]{36}\.jpg$'),
  status text not null default 'declarada' check (status in ('declarada', 'recusada'))
);
alter table doacoes enable row level security;
revoke all on doacoes from anon, authenticated;
grant insert (valor, nome, apelido, comprovante) on doacoes to anon, authenticated; -- não escolhe data nem status
grant select, update (status) on doacoes to authenticated;
create policy "qualquer um declara" on doacoes for insert to anon, authenticated with check (true);
create policy "admin lê" on doacoes for select to authenticated using (is_admin());
create policy "admin recusa/reativa" on doacoes for update to authenticated using (is_admin()) with check (is_admin());

-- Pagamentos da fatura do servidor (deduzem do saldo).
create table pagamentos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  mes text not null unique check (mes ~ '^\d{4}-\d{2}$'),
  valor int not null check (valor > 0),
  comprovante text not null
);
alter table pagamentos enable row level security;
revoke all on pagamentos from anon, authenticated;
grant select on pagamentos to anon, authenticated;
grant insert (mes, valor, comprovante), delete on pagamentos to authenticated;
create policy "todos veem" on pagamentos for select to anon, authenticated using (true);
create policy "admin registra" on pagamentos for insert to authenticated with check (is_admin());
create policy "admin apaga" on pagamentos for delete to authenticated using (is_admin());

-- Visões públicas: sem o nome real. O comprovante é público porque chega já tarjado (nomes inclusive).
create view doacoes_publicas as
  select id, criado_em, valor, coalesce(apelido, 'Anônimo') as exibir, comprovante
  from doacoes where status = 'declarada';

create view ranking as
  select coalesce((array_agg(apelido order by criado_em desc) filter (where apelido is not null))[1], 'Anônimo') as exibir,
         sum(valor)::int as total, count(*)::int as qtd, max(criado_em) as ultima
  from doacoes where status = 'declarada'
  group by lower(regexp_replace(trim(nome), '\s+', ' ', 'g')); -- mesma pessoa = mesmo nome

revoke all on doacoes_publicas, ranking from anon, authenticated;
grant select on doacoes_publicas, ranking to anon, authenticated;
grant execute on function is_admin() to authenticated;

-- Comprovantes públicos por link (já tarjados); listar a pasta continua só para admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('comprovantes-doacoes', 'comprovantes-doacoes', true, 3145728, array['image/jpeg']),
  ('comprovantes-servidor', 'comprovantes-servidor', true, 3145728, array['image/jpeg']);

create policy "doador envia comprovante" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'comprovantes-doacoes');
create policy "admin vê comprovante de doação" on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes-doacoes' and is_admin());
create policy "admin envia comprovante do servidor" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes-servidor' and is_admin());
create policy "admin apaga comprovante do servidor" on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes-servidor' and is_admin());
