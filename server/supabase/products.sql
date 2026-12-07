create table if not exists public.products (
  id text primary key,
  name text not null,
  category text not null,
  description text not null default '',
  image text,
  image_alt text,
  image_position text,
  options jsonb not null default '[]'::jsonb,
  price_unit text,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_active_sort_order_idx
  on public.products (active, sort_order);

alter table public.products enable row level security;

-- The frontend calls the Express API. Only the server's secret key reads this table.
revoke all on public.products from anon, authenticated;
grant select on public.products to service_role;

-- Initial catalogue rows can be managed in Supabase Table Editor or inserted here.
