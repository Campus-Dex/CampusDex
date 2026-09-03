'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { sanitizeFilterValue } from '@/lib/sanitize'
import type {
  BookDraft, BookWithCounts, LibraryBook, LibraryCategory, LibraryCopy,
} from '@/types/library'

import { logActivity } from '../activity-logs'

const PER_PAGE = 24

/** The catalogue is librarian-only for writes; reads are open to any member. */
async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null
  return isLibrarian(await getSessionRole()) ? user : null
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function fetchCategories(): Promise<LibraryCategory[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('library_categories')
    .select('id, name, code, parent_id')
    .is('deleted_at', null)
    .order('name')
  return (data || []) as LibraryCategory[]
}

/**
 * Catalogue search. Two queries, never N+1: the page of books, then their copy
 * counts in one grouped read of library_book_availability.
 */
export async function searchBooks(opts: {
  q?: string
  categoryId?: string
  availableOnly?: boolean
  page?: number
} = {}): Promise<{ books: BookWithCounts[]; total: number; error?: string }> {
  const supabase = await createClient()
  const page = Math.max(1, opts.page || 1)
  const from = (page - 1) * PER_PAGE

  let query = supabase
    .from('library_books')
    .select('*', { count: 'exact' })
    .is('deleted_at', null)

  const q = sanitizeFilterValue(opts.q || '')
  if (q) {
    // Postgres full text over the generated search_vector (migration 186).
    // websearch parses "quoted phrases" and -exclusions the way a librarian
    // typing into a search box expects.
    query = query.textSearch('search_vector', q, { type: 'websearch' })
  }
  if (opts.categoryId) query = query.eq('category_id', opts.categoryId)

  if (opts.availableOnly) {
    const { data: onShelf } = await supabase
      .from('library_book_availability')
      .select('book_id')
      .gt('available_copies', 0)
    // ponytail: sends every available book_id back as a filter list. Fine for a
    // college catalogue; if this ever passes ~10k titles, make availability a
    // column maintained by the issue/return RPCs and filter in SQL.
    query = query.in('id', ((onShelf || []) as { book_id: string }[]).map(r => r.book_id))
  }

  const { data, count, error } = await query
    .order('title')
    .range(from, from + PER_PAGE - 1)
  if (error) return { books: [], total: 0, error: error.message }

  const books = (data || []) as LibraryBook[]
  const counts = await copyCounts(books.map(b => b.id))

  return {
    books: books.map(b => ({
      ...b,
      total_copies: counts.get(b.id)?.total ?? 0,
      available_copies: counts.get(b.id)?.available ?? 0,
    })),
    total: count ?? 0,
  }
}

async function copyCounts(bookIds: string[]) {
  const counts = new Map<string, { total: number; available: number }>()
  if (bookIds.length === 0) return counts

  const supabase = await createClient()
  const { data } = await supabase
    .from('library_book_availability')
    .select('book_id, total_copies, available_copies')
    .in('book_id', bookIds)

  for (const row of (data || []) as any[]) {
    counts.set(row.book_id, { total: row.total_copies, available: row.available_copies })
  }
  return counts
}

/**
 * One title with its copies. The copy list carries status only — who is holding
 * a copy lives on library_loans, which students cannot read.
 */
export async function fetchBook(id: string): Promise<{
  book: LibraryBook | null
  copies: LibraryCopy[]
  error?: string
}> {
  const supabase = await createClient()

  const [{ data: book, error }, { data: copies }] = await Promise.all([
    supabase.from('library_books').select('*').eq('id', id).is('deleted_at', null).maybeSingle(),
    supabase
      .from('library_copies')
      .select('*')
      .eq('book_id', id)
      .is('deleted_at', null)
      .order('accession_number'),
  ])

  if (error) return { book: null, copies: [], error: error.message }
  return { book: (book || null) as LibraryBook | null, copies: (copies || []) as LibraryCopy[] }
}

// ---------------------------------------------------------------------------
// Book writes
// ---------------------------------------------------------------------------

type BookInput = Partial<Omit<LibraryBook, 'id' | 'created_at' | 'updated_at'>> & { title: string }

function checkBook(input: BookInput) {
  if (!input.title?.trim()) return 'Enter the book title.'
  if (input.publication_year && (input.publication_year < 1400 || input.publication_year > 2200)) {
    return 'That publication year does not look right.'
  }
  return null
}

export async function createBook(input: BookInput) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const invalid = checkBook(input)
  if (invalid) return { error: invalid }

  const supabase = await createClient()
  const { data, error } = await (supabase.from('library_books') as any)
    .insert({
      ...input,
      title: input.title.trim(),
      authors: input.authors ?? [],
      subject_tags: input.subject_tags ?? [],
      created_by: user.id,
      updated_by: user.id,
    })
    .select('id, title')
    .single()
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.book_create',
    entityType: 'library_book',
    entityId: data.id,
    after: { title: data.title, isbn_13: input.isbn_13 ?? null },
    description: `Catalogued "${data.title}"`,
  })
  revalidatePath('/library')
  return { bookId: data.id as string, success: `"${data.title}" added to the catalogue.` }
}

export async function updateBook(id: string, input: BookInput) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const invalid = checkBook(input)
  if (invalid) return { error: invalid }

  const supabase = await createClient()
  const { data: before } = await supabase
    .from('library_books').select('*').eq('id', id).maybeSingle()
  if (!before) return { error: 'Book not found.' }

  const { error } = await (supabase.from('library_books') as any)
    .update({ ...input, title: input.title.trim(), updated_by: user.id, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.book_update',
    entityType: 'library_book',
    entityId: id,
    before: { title: (before as any).title, publisher: (before as any).publisher },
    after: { title: input.title.trim(), publisher: input.publisher ?? null },
    description: `Edited "${input.title.trim()}"`,
  })
  revalidatePath('/library')
  return { success: 'Book updated.' }
}

/**
 * Soft delete. A title whose copies are out cannot be removed — the loan has to
 * come back first, otherwise the borrower's page points at nothing.
 */
export async function deleteBook(id: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { count } = await supabase
    .from('library_copies')
    .select('id', { count: 'exact', head: true })
    .eq('book_id', id)
    .eq('status', 'issued')
    .is('deleted_at', null)
  if ((count ?? 0) > 0) return { error: 'BOOK_HAS_ACTIVE_LOANS: a copy of this book is still out on loan.' }

  const now = new Date().toISOString()
  const { error } = await (supabase.from('library_books') as any)
    .update({ deleted_at: now, updated_by: user.id }).eq('id', id)
  if (error) return { error: error.message }

  // The copies go with the title: an accession register entry for a book that
  // is no longer catalogued is noise at the desk.
  await (supabase.from('library_copies') as any)
    .update({ deleted_at: now }).eq('book_id', id).is('deleted_at', null)

  await logActivity({
    userId: user.id,
    action: 'library.book_delete',
    entityType: 'library_book',
    entityId: id,
    description: 'Removed a book from the catalogue',
  })
  revalidatePath('/library')
  return { success: 'Book removed from the catalogue.' }
}

// ---------------------------------------------------------------------------
// Copy writes
// ---------------------------------------------------------------------------

type CopyInput = Partial<Pick<LibraryCopy,
  'barcode' | 'condition' | 'shelf_location' | 'acquisition_source' | 'vendor'
  | 'price_paise' | 'acquired_on' | 'notes'>>

/**
 * Add `count` physical copies of one title in a single call — the librarian
 * unpacks a carton of ten, not one book. Accession numbers come from the
 * database sequence (library_next_accession), so concurrent adds cannot
 * collide; a number typed by the librarian is used verbatim instead.
 */
export async function addCopies(
  bookId: string,
  count: number,
  input: CopyInput = {},
  accessionNumbers?: string[],
) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const n = Math.floor(count)
  if (!bookId) return { error: 'Pick a book first.' }
  if (!Number.isFinite(n) || n < 1 || n > 100) return { error: 'Add between 1 and 100 copies at a time.' }
  if (accessionNumbers && accessionNumbers.length !== n) {
    return { error: 'Enter an accession number for every copy, or none at all.' }
  }

  const supabase = await createClient()

  let numbers = accessionNumbers?.map(a => a.trim()).filter(Boolean)
  if (!numbers?.length) {
    const { data, error } = await supabase.rpc('library_next_accession' as any, { p_count: n })
    if (error) return { error: error.message }
    numbers = (data as string[]) ?? []
  }
  if (numbers.length !== n) return { error: 'Could not generate accession numbers.' }

  const { data, error } = await (supabase.from('library_copies') as any)
    .insert(numbers.map(accession_number => ({ ...input, book_id: bookId, accession_number })))
    .select('id, accession_number')
  // 23505: the accession number is already in the register. Never silently
  // reuse one — it is the library's legal numbering.
  if (error?.code === '23505') return { error: 'One of those accession numbers is already in the register.' }
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.copies_add',
    entityType: 'library_book',
    entityId: bookId,
    after: { count: n, accession_numbers: numbers },
    description: `Added ${n} cop${n === 1 ? 'y' : 'ies'} (${numbers[0]}${n > 1 ? `–${numbers[n - 1]}` : ''})`,
  })
  revalidatePath('/library')
  return { copies: data as { id: string; accession_number: string }[], success: `${n} cop${n === 1 ? 'y' : 'ies'} added.` }
}

export async function updateCopy(id: string, input: CopyInput & { status?: LibraryCopy['status'] }) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await supabase
    .from('library_copies').select('*').eq('id', id).maybeSingle()
  if (!before) return { error: 'Copy not found.' }

  // Circulation owns these two. Flipping them by hand would leave a loan row
  // pointing at a copy that says it is on the shelf.
  if (input.status && ['issued', 'reserved_hold'].includes(input.status)) {
    return { error: 'Issue and return the copy from the desk, not from the catalogue.' }
  }
  if ((before as any).status === 'issued' && input.status) {
    return { error: 'That copy is out on loan. Take it back first.' }
  }

  const { error } = await (supabase.from('library_copies') as any)
    .update({ ...input, updated_at: new Date().toISOString() }).eq('id', id)
  if (error?.code === '23505') return { error: 'That barcode is already on another copy.' }
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.copy_update',
    entityType: 'library_copy',
    entityId: id,
    before: { status: (before as any).status, shelf_location: (before as any).shelf_location },
    after: { status: input.status ?? (before as any).status, shelf_location: input.shelf_location ?? null },
    description: `Edited copy ${(before as any).accession_number}`,
  })
  revalidatePath('/library')
  return { success: 'Copy updated.' }
}

/**
 * Takes one physical copy off the inventory — a book pulped, sold off, or
 * written out of the accession register.
 *
 * Soft delete, matching deleteBook: the row stays so the accession number is
 * never silently reused and old loans still resolve to a real book. It simply
 * stops appearing anywhere, because every read in this module already filters
 * on deleted_at.
 */
export async function deleteCopy(id: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: copy } = await supabase
    .from('library_copies')
    .select('id, accession_number, status, book_id')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!copy) return { error: 'Copy not found.' }

  const c = copy as any

  // A copy someone is holding cannot leave the register: the loan would point
  // at a book that no longer exists, and the borrower's page would break.
  if (c.status === 'issued') {
    return { error: 'That copy is out on loan. Take it back first.', code: 'COPY_ON_LOAN' }
  }
  // Somebody is waiting at the desk for this exact copy. Removing it silently
  // strands their hold on a book that will never arrive.
  if (c.status === 'reserved_hold') {
    return { error: 'That copy is being held for a member. Cancel the hold first.', code: 'COPY_ON_HOLD' }
  }

  const { error } = await (supabase.from('library_copies') as any)
    .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id)
    .is('deleted_at', null)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.copy_delete',
    entityType: 'library_copy',
    entityId: id,
    before: { accession_number: c.accession_number, status: c.status },
    description: `Removed copy ${c.accession_number} from the inventory`,
  })

  revalidatePath('/library')
  return { success: `${c.accession_number} removed from the inventory.` }
}

// ---------------------------------------------------------------------------
// ISBN lookup
// ---------------------------------------------------------------------------

const isbnDigits = (isbn: string) => isbn.replace(/[^0-9Xx]/g, '').toUpperCase()

/**
 * Fills the add-book form from an ISBN. Returns a DRAFT — nothing is written,
 * the librarian still reviews and saves. A lookup failure is not an error: the
 * form simply opens empty, because typing the book in by hand must always work.
 *
 * ponytail: no cache. Open Library answers in ~300ms and the desk hits this a
 * few times a day; add caching only if that stops being true.
 */
export async function lookupIsbn(isbn: string): Promise<{ draft: BookDraft | null }> {
  const user = await verifyLibrarian()
  if (!user) return { draft: null }

  const clean = isbnDigits(isbn)
  if (clean.length !== 10 && clean.length !== 13) return { draft: null }

  try {
    const draft = (await fromOpenLibrary(clean)) ?? (await fromGoogleBooks(clean))
    return { draft }
  } catch {
    return { draft: null }
  }
}

async function fromOpenLibrary(isbn: string): Promise<BookDraft | null> {
  const res = await fetch(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    { signal: AbortSignal.timeout(6000) },
  )
  if (!res.ok) return null

  const body = (await res.json()) as Record<string, any>
  const b = body[`ISBN:${isbn}`]
  if (!b) return null

  const ids = b.identifiers || {}
  return {
    title: b.title ?? '',
    subtitle: b.subtitle ?? null,
    authors: (b.authors || []).map((a: any) => a.name).filter(Boolean),
    isbn_10: ids.isbn_10?.[0] ?? (isbn.length === 10 ? isbn : null),
    isbn_13: ids.isbn_13?.[0] ?? (isbn.length === 13 ? isbn : null),
    publisher: b.publishers?.[0]?.name ?? null,
    publication_year: parseYear(b.publish_date),
    page_count: b.number_of_pages ?? null,
    cover_url: b.cover?.medium ?? null,
  }
}

async function fromGoogleBooks(isbn: string): Promise<BookDraft | null> {
  const res = await fetch(
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`,
    { signal: AbortSignal.timeout(6000) },
  )
  if (!res.ok) return null

  const body = (await res.json()) as any
  const v = body.items?.[0]?.volumeInfo
  if (!v) return null

  const ids: any[] = v.industryIdentifiers || []
  return {
    title: v.title ?? '',
    subtitle: v.subtitle ?? null,
    authors: v.authors ?? [],
    isbn_10: ids.find(i => i.type === 'ISBN_10')?.identifier ?? null,
    isbn_13: ids.find(i => i.type === 'ISBN_13')?.identifier ?? null,
    publisher: v.publisher ?? null,
    publication_year: parseYear(v.publishedDate),
    page_count: v.pageCount ?? null,
    cover_url: v.imageLinks?.thumbnail ?? null,
  }
}

/** Publish dates arrive as "2009", "Jul 2009" or "2009-07-31". Take the year. */
function parseYear(raw?: string): number | null {
  const year = Number(raw?.match(/\d{4}/)?.[0])
  return Number.isFinite(year) ? year : null
}
