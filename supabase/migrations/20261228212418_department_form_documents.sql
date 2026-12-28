-- Department forms: editable documents F-01..F-18 saved as one row per document.
create table public.form_documents (
  id uuid primary key default gen_random_uuid(),
  form_code text not null,
  department text not null,
  title text not null,
  doc_number text,
  doc_date text,
  data jsonb not null default '{}'::jsonb,
  rev integer not null default 1,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint form_documents_form_code_check check (form_code ~ '^F-(0[1-9]|1[0-8])$'),
  constraint form_documents_department_check check (department in ('quality','warehouse','purchasing','production','sales','finance')),
  constraint form_documents_title_len check (char_length(title) between 1 and 160),
  constraint form_documents_doc_number_len check (doc_number is null or char_length(doc_number) <= 80),
  constraint form_documents_doc_date_len check (doc_date is null or char_length(doc_date) <= 40),
  constraint form_documents_data_object check (jsonb_typeof(data) = 'object'),
  constraint form_documents_data_size check (octet_length(data::text) <= 262144),
  constraint form_documents_rev_positive check (rev > 0)
);

create index form_documents_form_code_idx on public.form_documents (form_code, updated_at desc);
create index form_documents_updated_at_idx on public.form_documents (updated_at desc);

-- Server-side audit stamps + optimistic revision counter. Clients cannot set
-- rev, created_by, updated_by, created_at or updated_at directly.
create or replace function public.stamp_form_document()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if tg_op = 'INSERT' then
    new.rev := 1;
    new.created_at := now();
    new.created_by := (select email from public.user_roles where user_id = auth.uid());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  else
    new.rev := old.rev + 1;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := (select email from public.user_roles where user_id = auth.uid());
  end if;
  return new;
end;
$$;

create trigger form_documents_stamp
  before insert or update on public.form_documents
  for each row execute function public.stamp_form_document();

alter table public.form_documents enable row level security;

-- Approved users (viewer/editor) read every department document; only editors
-- create, update or delete. my_role() is evaluated once per statement.
create policy "form docs read" on public.form_documents
  for select to authenticated
  using ((select public.my_role()) = any (array['viewer'::public.app_role, 'editor'::public.app_role]));

create policy "form docs ins" on public.form_documents
  for insert to authenticated
  with check ((select public.my_role()) = 'editor'::public.app_role);

create policy "form docs upd" on public.form_documents
  for update to authenticated
  using ((select public.my_role()) = 'editor'::public.app_role)
  with check ((select public.my_role()) = 'editor'::public.app_role);

create policy "form docs del" on public.form_documents
  for delete to authenticated
  using ((select public.my_role()) = 'editor'::public.app_role);

-- Least-privilege API grants (default privileges were revoked for future tables).
revoke all on table public.form_documents from anon, public;
grant select, insert, update, delete on table public.form_documents to authenticated;
