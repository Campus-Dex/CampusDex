-- ============================================================================
-- CampusDex — Library catalogue (186)
-- ----------------------------------------------------------------------------
-- 184 deliberately shipped without a catalogue: a loan carried a free-text
-- title, so there was nothing to be unique on and no way to answer "how many
-- copies of this do we own, and where are they". This migration adds the two
-- tables that answer it.
--
-- The book/copy split is the structural decision the rest of the module rests
-- on and must not be merged: `library_books` is ONE row per title/edition, no
-- matter how many physical copies sit on the shelf; `library_copies` is the
-- physical item, and it is the copy — never the title — that gets issued,
-- goes missing, or is weeded out of the collection.
-- ============================================================================

-- ─── 1. Subject / collection tree ──────────────────────────────────────────
-- A shelving aid, not a classification scheme. Dewey and friends are out of
-- scope; this is "Computer Science > Algorithms" and nothing more.

create table if not exists public.library_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text,
  parent_id uuid references public.library_categories(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists library_categories_live_idx
  on public.library_categories(deleted_at);
create index if not exists library_categories_parent_idx
  on public.library_categories(parent_id);

-- ─── 2. Bibliographic record ───────────────────────────────────────────────

create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text,
  -- jsonb array of names. A books table with author_1..author_5 columns is the
  -- classic mistake here; a separate authors table buys nothing until someone
  -- wants an author page, which is not a v1 feature.
  authors jsonb not null default '[]'::jsonb,
  isbn_10 text,
  isbn_13 text,
  publisher text,
  edition text,
  publication_year integer check (publication_year between 1400 and 2200),
  language text not null default 'en',
  category_id uuid references public.library_categories(id) on delete set null,
  subject_tags jsonb not null default '[]'::jsonb,
  description text,
  -- ImageKit, same as every other image in the app. No Supabase Storage.
  cover_url text,
  cover_file_id text,
  page_count integer check (page_count > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz
);

-- Search. Postgres full text, not a hand-rolled ILIKE across four columns: a
-- generated column cannot drift from the row it indexes, so there is no sync
-- code to forget. Queried from the app with .textSearch('search_vector', q).
alter table public.library_books
  add column if not exists search_vector tsvector
  generated always as (
    to_tsvector('english',
      coalesce(title, '') || ' ' ||
      coalesce(subtitle, '') || ' ' ||
      coalesce(authors::text, '') || ' ' ||
      coalesce(publisher, '') || ' ' ||
      coalesce(subject_tags::text, '')
    )
  ) stored;

create index if not exists library_books_search_idx
  on public.library_books using gin(search_vector);
create index if not exists library_books_live_idx
  on public.library_books(deleted_at);
create index if not exists library_books_isbn_idx
  on public.library_books(isbn_13);
create index if not exists library_books_category_idx
  on public.library_books(category_id);

-- ─── 3. The physical copy ──────────────────────────────────────────────────

create table if not exists public.library_copies (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.library_books(id) on delete cascade,
  -- The library's legal register number. Handed out once and never reused,
  -- which is why the unique constraint is unconditional and covers copies that
  -- have been lost or weeded.
  accession_number text not null unique,
  barcode text,
  status text not null default 'available' check (status in (
    'available', 'issued', 'reserved_hold', 'in_transit', 'lost', 'damaged', 'withdrawn'
  )),
  condition text not null default 'good' check (condition in ('new', 'good', 'fair', 'poor')),
  shelf_location text,
  -- Reserved for a second branch. Always null today; here so multi-branch is a
  -- backfill rather than a table rewrite.
  branch_id uuid,
  acquisition_source text check (acquisition_source in ('purchase', 'donation', 'grant', 'transfer')),
  vendor text,
  -- Paise, like every money column in this module. The default replacement
  -- charge when the copy is declared lost.
  price_paise integer check (price_paise >= 0),
  acquired_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- A copy may have no barcode (small libraries just use the accession number),
-- but two copies may not share one.
create unique index if not exists library_copies_barcode_idx
  on public.library_copies(barcode) where barcode is not null;

create index if not exists library_copies_book_idx
  on public.library_copies(book_id, status);
create index if not exists library_copies_status_idx
  on public.library_copies(status);

-- ─── 4. Accession numbers ──────────────────────────────────────────────────
-- A sequence, not a counter column read and written by the app: two librarians
-- adding copies at the same moment must not be able to mint the same number.
-- The prefix lives in library_settings (187); the sequence is just the digits.

create sequence if not exists public.library_accession_seq;

-- ─── 5. Availability ───────────────────────────────────────────────────────
-- Copy counts per title, as one grouped pass. Every catalogue listing needs
-- them, and computing them per row in the app is the N+1 this exists to avoid.

-- security_invoker: the view reads library_copies as the CALLER, so it obeys
-- their RLS instead of the view owner's. Nothing is hidden by that today (copy
-- rows are readable by every signed-in user), but a definer-rights view is
-- what Supabase's own database linter flags, and it would quietly leak if the
-- copies policy is ever tightened.
create or replace view public.library_book_availability
  with (security_invoker = true) as
  select
    book_id,
    count(*)::int as total_copies,
    count(*) filter (where status = 'available')::int as available_copies
  from public.library_copies
  where deleted_at is null
  group by book_id;

-- ─── 6. RLS ────────────────────────────────────────────────────────────────
-- The catalogue is a public shelf: any signed-in user browses it. Only the
-- librarian writes. Note the split from 184 — staff (incl. admins) read loans,
-- but writing the collection is the librarian's job alone.

alter table public.library_categories enable row level security;
alter table public.library_books enable row level security;
alter table public.library_copies enable row level security;

drop policy if exists "Anyone can browse categories" on public.library_categories;
create policy "Anyone can browse categories"
  on public.library_categories for select using (true);

drop policy if exists "Librarians manage categories" on public.library_categories;
create policy "Librarians manage categories"
  on public.library_categories for all
  using (public.has_role('librarian'))
  with check (public.has_role('librarian'));

drop policy if exists "Anyone can browse books" on public.library_books;
create policy "Anyone can browse books"
  on public.library_books for select using (true);

drop policy if exists "Librarians manage books" on public.library_books;
create policy "Librarians manage books"
  on public.library_books for all
  using (public.has_role('librarian'))
  with check (public.has_role('librarian'));

-- Students see that a copy exists and whether it is on the shelf. Who is
-- holding it is on library_loans, which they cannot read.
drop policy if exists "Anyone can see copy availability" on public.library_copies;
create policy "Anyone can see copy availability"
  on public.library_copies for select using (true);

drop policy if exists "Librarians manage copies" on public.library_copies;
create policy "Librarians manage copies"
  on public.library_copies for all
  using (public.has_role('librarian'))
  with check (public.has_role('librarian'));

grant select on public.library_book_availability to authenticated;
