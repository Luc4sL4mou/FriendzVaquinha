-- Rode uma vez no banco já criado (pentest de 2026-12-05).
drop policy "doador envia comprovante" on storage.objects;
create policy "doador envia comprovante" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'comprovantes-doacoes' and name ~ '^\d{4}-\d{2}/[0-9a-f-]{36}\.jpg$');

-- Freio contra abuso, sem aprovação manual: comprovante tem de existir, não se repete, e há limite de envios.
alter table doacoes add constraint comprovante_unico unique (comprovante);
create function freio_doacoes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- shortcut: limite global; um abusador pode travar doações legítimas por 10 min. Limitar por IP exige função própria.
  if (select count(*) from doacoes where criado_em > now() - interval '10 minutes') >= 15 then
    raise exception 'Muitas doações em pouco tempo. Tente de novo em alguns minutos.';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'comprovantes-doacoes' and name = new.comprovante) then
    raise exception 'Comprovante não encontrado.';
  end if;
  return new;
end $$;
create trigger freio before insert on doacoes for each row execute function freio_doacoes();
