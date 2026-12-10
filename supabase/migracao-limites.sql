-- Rode uma vez no banco já criado, depois de migracao-seguranca.sql (pentest de 2026-12-08).
begin;

-- Freio por IP, com um teto geral mais alto: um abusador sozinho não trava os outros.
alter table doacoes add column origem text; -- hash do IP; fora do grant de insert, só o gatilho preenche
create or replace function freio_doacoes() returns trigger language plpgsql security definer set search_path = public as $$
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

-- Limite de arquivos enviados sem doação registrada, para não encherem o espaço.
-- shortcut: limite geral (o storage não informa o IP ao banco); um abusador pode travar envios por até 1 h.
create function cabe_comprovante() returns boolean language sql volatile security definer set search_path = public as $$
  select count(*) < 20 from storage.objects o
  where o.bucket_id = 'comprovantes-doacoes' and o.created_at > now() - interval '1 hour'
    and not exists (select 1 from doacoes d where d.comprovante = o.name)
$$;
alter policy "doador envia comprovante" on storage.objects
  with check (bucket_id = 'comprovantes-doacoes' and name ~ '^\d{4}-\d{2}/[0-9a-f-]{36}\.jpg$' and public.cabe_comprovante());

-- Alinha a view com o schema.sql (sobrava a coluna comprovante, sempre nula).
drop view doacoes_publicas;
create view doacoes_publicas as
  select id, criado_em, valor, coalesce(apelido, 'Anônimo') as exibir
  from doacoes where status = 'declarada';
revoke all on doacoes_publicas from anon, authenticated;
grant select on doacoes_publicas to anon, authenticated;

commit;
