-- Administrator-managed accounts: create and delete users from Users & access.
-- SECURITY DEFINER functions (the auth schema is not exposed to the API) with
-- an explicit admin check, server-side validation and audit entries. Passwords
-- are hashed with bcrypt through pgcrypto; no plain password is stored/logged.

create or replace function public.admin_create_user(
  p_email text,
  p_password text,
  p_role text,
  p_timesheet boolean
)
returns jsonb
language plpgsql
security definer
set search_path = 'public, extensions'
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_role public.app_role;
  v_ts boolean := coalesce(p_timesheet, false);
  v_id uuid := gen_random_uuid();
  v_actor uuid := auth.uid();
  v_actor_email text;
begin
  if not public.is_admin() then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if v_email !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$' then
    raise exception 'USER_EMAIL_INVALID' using errcode = 'P0001';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'USER_PASSWORD_TOO_SHORT' using errcode = 'P0001';
  end if;
  if length(p_password) > 72 then
    raise exception 'USER_PASSWORD_TOO_LONG' using errcode = 'P0001';
  end if;
  if p_role is null or p_role not in ('pending', 'viewer', 'editor', 'admin') then
    raise exception 'USER_ROLE_INVALID' using errcode = 'P0001';
  end if;
  v_role := p_role::public.app_role;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'USER_EMAIL_TAKEN' using errcode = '23505';
  end if;
  select email into v_actor_email from public.user_roles where user_id = v_actor;

  -- Creating the auth user fires handle_new_user (default pending role), then
  -- we apply the chosen role/timesheet. Suppress the automatic access.update
  -- audit and write one explicit user.create entry instead.
  perform set_config('app.audit_suppress', 'on', true);
  insert into auth.users
    (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
     confirmation_token, recovery_token, email_change_token_new, email_change,
     raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmed_at,
     is_sso_user, is_anonymous)
  values
    ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
     extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
     '', '', '', '',
     jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
     jsonb_build_object('email_verified', true), now(), now(), now(), false, false);
  insert into auth.identities (user_id, provider_id, identity_data, provider, email, last_sign_in_at, created_at, updated_at)
  values (v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    'email', v_email, null, now(), now());
  insert into public.user_roles (user_id, email) values (v_id, v_email)
    on conflict (user_id) do nothing;
  update public.user_roles set role = v_role, timesheet = v_ts where user_id = v_id;
  perform set_config('app.audit_suppress', 'off', true);

  insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
  values (v_actor, v_actor_email, 'user.create', 'user_access', v_id::text,
    format('Account created: %s (%s, timesheet %s)', v_email, v_role,
      case when v_ts then 'on' else 'off' end),
    jsonb_build_object('user_id', v_id, 'email', v_email, 'role', v_role, 'timesheet', v_ts));
  return jsonb_build_object('user_id', v_id, 'email', v_email, 'role', v_role, 'timesheet', v_ts);
end;
$$;
revoke all on function public.admin_create_user(text, text, text, boolean) from public, anon;
grant execute on function public.admin_create_user(text, text, text, boolean) to authenticated;

create or replace function public.admin_delete_user(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public'
as $$
declare
  v_actor uuid := auth.uid();
  v_actor_email text;
  v_target record;
begin
  if not public.is_admin() then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_user_id = v_actor then
    raise exception 'CANNOT_DELETE_SELF' using errcode = 'P0001';
  end if;
  select user_id, email, role, timesheet into v_target from public.user_roles where user_id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_target.role = 'admin'::public.app_role
     and not exists (select 1 from public.user_roles where role = 'admin'::public.app_role and user_id <> p_user_id) then
    raise exception 'LAST_ADMIN_REQUIRED' using errcode = 'P0001';
  end if;
  select email into v_actor_email from public.user_roles where user_id = v_actor;

  -- Deleting the auth user cascades to auth.identities and public.user_roles.
  -- Suppress the automatic access.delete audit and write one explicit entry.
  perform set_config('app.audit_suppress', 'on', true);
  delete from auth.users where id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;
  perform set_config('app.audit_suppress', 'off', true);

  insert into public.audit_log (actor_id, actor_email, action, entity_type, entity_id, summary, details)
  values (v_actor, v_actor_email, 'user.delete', 'user_access', p_user_id::text,
    format('Account deleted: %s (%s)', coalesce(v_target.email, p_user_id::text), v_target.role),
    jsonb_build_object('user_id', p_user_id, 'email', v_target.email, 'role', v_target.role, 'timesheet', v_target.timesheet));
  return jsonb_build_object('user_id', p_user_id, 'email', v_target.email);
end;
$$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

notify pgrst, 'reload schema';
