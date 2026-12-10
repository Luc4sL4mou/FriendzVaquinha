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
  status text not null default 'declarada' check (status in ('declarada', 'recusada')),
  origem text -- hash do IP, preenchido pelo gatilho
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

-- Visões públicas: sem nome real nem comprovante dos doadores.
create view doacoes_publicas as
  select id, criado_em, valor, coalesce(apelido, 'Anônimo') as exibir
  from doacoes where status = 'declarada';

create view ranking as
  select coalesce((array_agg(apelido order by criado_em desc) filter (where apelido is not null))[1], 'Anônimo') as exibir,
         sum(valor)::int as total, count(*)::int as qtd, max(criado_em) as ultima
  from doacoes where status = 'declarada'
  group by lower(regexp_replace(trim(nome), '\s+', ' ', 'g')); -- mesma pessoa = mesmo nome

revoke all on doacoes_publicas, ranking from anon, authenticated;
grant select on doacoes_publicas, ranking to anon, authenticated;
grant execute on function is_admin() to authenticated;

-- Comprovantes: doações (privado, só admin vê) e servidor (público).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('comprovantes-doacoes', 'comprovantes-doacoes', false, 3145728, array['image/jpeg']),
  ('comprovantes-servidor', 'comprovantes-servidor', true, 3145728, array['image/jpeg']);

-- Limite de arquivos enviados sem doação registrada, para não encherem o espaço.
-- shortcut: limite geral (o storage não informa o IP ao banco); um abusador pode travar envios por até 1 h.
create function cabe_comprovante() returns boolean language sql volatile security definer set search_path = public as $$
  select count(*) < 20 from storage.objects o
  where o.bucket_id = 'comprovantes-doacoes' and o.created_at > now() - interval '1 hour'
    and not exists (select 1 from doacoes d where d.comprovante = o.name)
$$;
create policy "doador envia comprovante" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'comprovantes-doacoes' and name ~ '^\d{4}-\d{2}/[0-9a-f-]{36}\.jpg$' and public.cabe_comprovante());
create policy "admin vê comprovante de doação" on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes-doacoes' and is_admin());
create policy "admin envia comprovante do servidor" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes-servidor' and is_admin());
create policy "admin apaga comprovante do servidor" on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes-servidor' and is_admin());

-- Freio contra abuso, sem aprovação manual: comprovante tem de existir, não se repete, e há limite de envios por IP.
alter table doacoes add constraint comprovante_unico unique (comprovante);
create function freio_doacoes() returns trigger language plpgsql security definer set search_path = public as $$
declare
  cab json := nullif(current_setting('request.headers', true), '')::json;
begin
  perform pg_advisory_xact_lock(hashtext('freio_doacoes')); -- envios simultâneos não furam a contagem
  new.origem := md5(coalesce(cab ->> 'cf-connecting-ip', cab ->> 'x-forwarded-for'));
  -- shortcut: teto geral de 60; quem tiver muitos IPs ainda trava por 10 min. Captcha se acontecer.
  if (select count(*) from doacoes where origem = new.origem and criado_em > now() - interval '10 minutes') >= 3
     or (select count(*) from doacoes where criado_em > now() - interval '10 minutes') >= 60 then
    raise exception 'Muitas doações em pouco tempo. Tente de novo em alguns minutos.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'comprovantes-doacoes' and name = new.comprovante) then
    raise exception 'Comprovante não encontrado.';
  end if;
  return new;
end $$;
create trigger freio before insert on doacoes for each row execute function freio_doacoes();
