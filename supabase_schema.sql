-- PharmaLab demo schema for Supabase (PostgreSQL).
-- The policies below make a single shared classroom demo work without a login screen.
-- Before public production use, replace these broad demo policies with authenticated,
-- teacher/student role policies and workspace ownership checks.

create extension if not exists pgcrypto;

create table if not exists public.drug_specs (
  id text primary key,
  generic_name text not null check (length(trim(generic_name)) > 0),
  dosage text not null check (length(trim(dosage)) > 0),
  dosage_form text not null check (length(trim(dosage_form)) > 0),
  pharmacological_class text,
  brand_name text,
  indications text,
  photo_url text,
  category text not null check (category in ('OTC', 'RX')),
  quantity integer not null default 0 check (quantity >= 0),
  box_color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.drug_specs add column if not exists pharmacological_class text;

create table if not exists public.teaching_packages (
  id text primary key,
  code text not null unique check (length(trim(code)) > 0),
  title text not null check (length(trim(title)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.package_stock (
  package_id text not null references public.teaching_packages(id) on delete cascade,
  drug_id text not null references public.drug_specs(id) on delete cascade,
  quantity integer not null check (quantity >= 0),
  sort_order integer not null default 0,
  primary key (package_id, drug_id)
);

create table if not exists public.prescriptions (
  id text primary key,
  package_id text not null references public.teaching_packages(id) on delete cascade,
  patient_name text not null check (length(trim(patient_name)) > 0),
  patient_age integer not null check (patient_age >= 0),
  diagnosis text not null check (length(trim(diagnosis)) > 0),
  time_limit_seconds integer not null default 180 check (time_limit_seconds between 1 and 7200),
  sort_order integer not null default 0
);
alter table public.prescriptions add column if not exists time_limit_seconds integer not null default 180 check (time_limit_seconds between 1 and 7200);

create table if not exists public.prescription_items (
  id text primary key,
  prescription_id text not null references public.prescriptions(id) on delete cascade,
  drug_id text not null references public.drug_specs(id) on delete restrict,
  drug_name text not null,
  required_generic_name text not null default '',
  required_dosage text not null default '',
  required_dosage_form text not null default '一般錠劑',
  required_category text not null check (required_category in ('OTC', 'RX')),
  dosage_instruction text not null,
  required_quantity integer not null check (required_quantity > 0),
  sort_order integer not null default 0
);
alter table public.prescription_items add column if not exists required_generic_name text not null default '';
alter table public.prescription_items add column if not exists required_dosage text not null default '';
alter table public.prescription_items add column if not exists required_dosage_form text not null default '一般錠劑';

create index if not exists package_stock_order_idx on public.package_stock(package_id, sort_order);
create index if not exists prescriptions_package_order_idx on public.prescriptions(package_id, sort_order);
create index if not exists prescription_items_order_idx on public.prescription_items(prescription_id, sort_order);

create table if not exists public.pharmacy_workspaces (
  id text primary key default 'default',
  snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object'),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_violations (
  id text primary key,
  workspace_id text not null references public.pharmacy_workspaces(id) on delete cascade default 'default',
  timestamp timestamptz not null default now(),
  type text not null check (type in ('MISPLACEMENT_RX_IN_OTC', 'MISPLACEMENT_OTC_IN_RX')),
  drug_name text not null,
  shelf_id text not null,
  deduction integer not null default 0 check (deduction >= 0),
  is_resolved boolean not null default false
);

create table if not exists public.assessment_reports (
  id text primary key,
  workspace_id text not null references public.pharmacy_workspaces(id) on delete cascade default 'default',
  total_score integer not null check (total_score between 0 and 100),
  breakdown jsonb not null check (jsonb_typeof(breakdown) = 'object'),
  violations jsonb not null default '[]'::jsonb check (jsonb_typeof(violations) = 'array'),
  dispensing_errors text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.assessment_records (
  id text primary key,
  workspace_id text not null references public.pharmacy_workspaces(id) on delete cascade default 'default',
  package_code text not null default '',
  package_title text not null default '',
  prescription_id text not null default '',
  patient_name text not null default '',
  total_score integer not null check (total_score between 0 and 100),
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists assessment_records_created_idx on public.assessment_records(workspace_id, created_at desc);

grant select, insert, update, delete on public.drug_specs to anon, authenticated;
grant select, insert, update, delete on public.teaching_packages to anon, authenticated;
grant select, insert, update, delete on public.package_stock to anon, authenticated;
grant select, insert, update, delete on public.prescriptions to anon, authenticated;
grant select, insert, update, delete on public.prescription_items to anon, authenticated;
grant select, insert, update, delete on public.pharmacy_workspaces to anon, authenticated;
grant select, insert, update, delete on public.audit_violations to anon, authenticated;
grant select, insert, update, delete on public.assessment_reports to anon, authenticated;
grant select, insert, update, delete on public.assessment_records to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;

alter table public.drug_specs enable row level security;
alter table public.teaching_packages enable row level security;
alter table public.package_stock enable row level security;
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;
alter table public.pharmacy_workspaces enable row level security;
alter table public.audit_violations enable row level security;
alter table public.assessment_reports enable row level security;
alter table public.assessment_records enable row level security;

drop policy if exists "classroom demo access" on public.drug_specs;
create policy "classroom demo access" on public.drug_specs for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.teaching_packages;
create policy "classroom demo access" on public.teaching_packages for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.package_stock;
create policy "classroom demo access" on public.package_stock for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.prescriptions;
create policy "classroom demo access" on public.prescriptions for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.prescription_items;
create policy "classroom demo access" on public.prescription_items for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.pharmacy_workspaces;
create policy "classroom demo access" on public.pharmacy_workspaces for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.audit_violations;
create policy "classroom demo access" on public.audit_violations for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.assessment_reports;
create policy "classroom demo access" on public.assessment_reports for all to anon, authenticated using (true) with check (true);
drop policy if exists "classroom demo access" on public.assessment_records;
create policy "classroom demo access" on public.assessment_records for all to anon, authenticated using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('drug-photos', 'drug-photos', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "classroom demo image access" on storage.objects;
create policy "classroom demo image access" on storage.objects for select to anon, authenticated using (bucket_id = 'drug-photos');
drop policy if exists "classroom demo image upload" on storage.objects;
create policy "classroom demo image upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'drug-photos');
drop policy if exists "classroom demo image update" on storage.objects;
create policy "classroom demo image update" on storage.objects for update to anon, authenticated using (bucket_id = 'drug-photos') with check (bucket_id = 'drug-photos');
drop policy if exists "classroom demo image delete" on storage.objects;
create policy "classroom demo image delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'drug-photos');

