-- Per-user page access: administrators choose which pages an account may use.
-- Allowed keys: water, inventory, production, analysis, forms, timesheet.
-- Existing rows and new rows default to every page (preserves current access);
-- an empty array means no pages (Home stays available as the hub).
alter table public.user_roles
  add column if not exists pages text[] not null
  default array['water','inventory','production','analysis','forms','timesheet']::text[];

alter table public.user_roles drop constraint if exists user_roles_pages_allowed;
alter table public.user_roles add constraint user_roles_pages_allowed
  check (pages <@ array['water','inventory','production','analysis','forms','timesheet']::text[]);

-- Access audit now includes the pages selection in before/after details and
-- marks page-only changes in the summary.
create or replace function public.user_roles_audit()
returns trigger
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_email text;
  v_pages_changed boolean;
begin
  if current_setting('app.audit_suppress', true) = 'on' then
    return coalesce(new, old);
  end if;
  select email into v_actor_email from public.user_roles where user_id = v_actor;
  if tg_op = 'UPDATE' then
    if old.role is not distinct from new.role
       and old.timesheet is not distinct from new.timesheet
       and old.email is not distinct from new.email
       and old.pages is not distinct from new.pages then
      return new;
    end if;
    v_pages_changed := old.pages is distinct from new.pages;
    insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
    values (v_actor, v_actor_email, 'access.update', 'user_access', new.user_id::text,
      format('Access for %s changed: %s / timesheet %s -> %s / timesheet %s%s',
        coalesce(new.email, new.user_id::text), old.role,
        case when old.timesheet then 'on' else 'off' end, new.role,
        case when new.timesheet then 'on' else 'off' end,
        case when v_pages_changed then ' · pages updated' else '' end),
      jsonb_build_object('email', new.email,
        'before', jsonb_build_object('role', old.role, 'timesheet', old.timesheet, 'pages', to_jsonb(old.pages)),
        'after', jsonb_build_object('role', new.role, 'timesheet', new.timesheet, 'pages', to_jsonb(new.pages))));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
    values (v_actor, v_actor_email, 'access.delete', 'user_access', old.user_id::text,
      format('Access removed for %s (%s)', coalesce(old.email, old.user_id::text), old.role),
      jsonb_build_object('before', jsonb_build_object('email', old.email, 'role', old.role, 'timesheet', old.timesheet, 'pages', to_jsonb(old.pages))));
    return old;
  end if;
  return coalesce(new, old);
end;
$$;
revoke execute on function public.user_roles_audit() from public, anon, authenticated;

notify pgrst, 'reload schema';
