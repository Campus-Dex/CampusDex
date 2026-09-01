-- CampusDex — 185: the copy's unique code on a loan
-- ---------------------------------------------------------------------------
-- Each physical copy carries a code (accession number / barcode). It is
-- recorded on the loan so the desk and the borrower both name the same copy.

alter table public.library_issues
  add column if not exists book_code text;

-- Uniqueness belongs to the OUTSTANDING loans, not the whole table: a copy is
-- in one pair of hands at a time, but the same code is issued again every time
-- it comes back. A plain unique constraint would make a copy issuable once,
-- ever. Nullable, so loans recorded before this migration stay valid.
create unique index if not exists library_issues_code_out_idx
  on public.library_issues(book_code)
  where returned_on is null and book_code is not null;
