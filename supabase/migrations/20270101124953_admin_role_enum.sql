-- Administrator role: add the enum value in its own migration. PostgreSQL
-- does not allow a freshly added enum value to be used in the same
-- transaction, so all policies/functions that reference 'admin' live in the
-- following migration (administrator_role).
alter type public.app_role add value if not exists 'admin';
