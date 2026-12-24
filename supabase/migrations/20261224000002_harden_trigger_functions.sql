-- Security advisor hardening: lock search_path on handle_updated_at and
-- revoke public/anon/authenticated EXECUTE on trigger-only handle_new_user().

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
