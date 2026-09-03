'use client'

import { useEffect, useState } from 'react'
import { BookMarked, Copy, Loader2, Search, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import {
  addCopies, createBook, deleteCopy, fetchBook, lookupIsbn, searchBooks,
} from '@/actions/library/catalog'
import { markCopyFound, markCopyLost } from '@/actions/library/fines'
import type { BookWithCounts, LibraryCopy } from '@/types/library'

import { Action, BookCode, Field, PrimaryButton, Section, Spinner, paise, rupeesToPaise } from './library-ui'

/** Add titles, add copies, see what the library owns. */
export function CatalogPanel() {
  const [q, setQ] = useState('')
  const [books, setBooks] = useState<BookWithCounts[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [openBook, setOpenBook] = useState<string | null>(null)

  const reload = () => setTick(t => t + 1)

  useEffect(() => {
    searchBooks({ q }).then(res => {
      if (res.error) toast.error(res.error)
      setBooks(res.books)
      setLoading(false)
    })
    // q is applied on submit, not per keystroke — see runSearch.
  }, [tick])

  return (
    <div className="space-y-8">
      <AddBookForm onAdded={reload} />

      <section className="space-y-3">
        <form
          onSubmit={e => { e.preventDefault(); reload() }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search the catalogue by title, author or publisher..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold"
          >
            Search
          </button>
        </form>

        {loading ? (
          <Spinner />
        ) : books.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            {q ? 'Nothing matched that.' : 'The catalogue is empty. Add the first book above.'}
          </p>
        ) : (
          books.map(book => (
            <div key={book.id} className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden">
              <button
                onClick={() => setOpenBook(openBook === book.id ? null : book.id)}
                className="w-full flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-left hover:bg-[hsl(var(--muted)/0.5)] transition-colors"
              >
                <div className="flex-1 min-w-[12rem]">
                  <p className="font-semibold text-sm">{book.title}</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {book.authors.join(', ') || 'Unknown author'}
                    {book.publication_year ? ` · ${book.publication_year}` : ''}
                    {book.publisher ? ` · ${book.publisher}` : ''}
                  </p>
                </div>
                <p className="text-sm font-medium">
                  <span className={book.available_copies > 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}>
                    {book.available_copies} on shelf
                  </span>
                  <span className="text-[hsl(var(--muted-foreground))]"> / {book.total_copies}</span>
                </p>
              </button>

              {openBook === book.id && <CopyList bookId={book.id} onChanged={reload} />}
            </div>
          ))
        )}
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------------

/** The copies of one title, and the form that adds more of them. */
function CopyList({ bookId, onChanged }: { bookId: string; onChanged: () => void }) {
  const [copies, setCopies] = useState<LibraryCopy[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)

  const [count, setCount] = useState('1')
  const [shelf, setShelf] = useState('')
  const [price, setPrice] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    fetchBook(bookId).then(res => {
      setCopies(res.copies)
      setLoading(false)
    })
  }, [bookId, tick])

  const reload = () => { setTick(t => t + 1); onChanged() }

  async function onAdd() {
    const n = Number(count)
    const paisePrice = price.trim() ? rupeesToPaise(price) : undefined
    if (price.trim() && !Number.isFinite(paisePrice!)) return toast.error('That price is not a number.')

    setAdding(true)
    const res = await addCopies(bookId, n, {
      shelf_location: shelf.trim() || null,
      price_paise: paisePrice ?? null,
    })
    setAdding(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setCount('1')
    setPrice('')
    reload()
  }

  return (
    <div className="border-t border-[hsl(var(--border))] p-4 space-y-3 bg-[hsl(var(--muted)/0.25)]">
      {loading ? (
        <Spinner />
      ) : (
        <div className="space-y-2">
          {copies.map(copy => (
            <CopyRow key={copy.id} copy={copy} busy={busy} setBusy={setBusy} onChanged={reload} />
          ))}
          {copies.length === 0 && (
            <p className="text-sm text-[hsl(var(--muted-foreground))]">No copies yet.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-[hsl(var(--border)/0.5)]">
        <Field label="Copies" value={count} onChange={setCount} type="number" min={1} max={100} className="w-24" />
        <Field label="Shelf" value={shelf} onChange={setShelf} placeholder="Rack 12 / Shelf C" className="w-48" />
        <Field label="Price ₹" value={price} onChange={setPrice} placeholder="450" className="w-32" />
        <PrimaryButton onClick={onAdd} busy={adding}>
          <Copy className="w-4 h-4" />
          Add copies
        </PrimaryButton>
      </div>
    </div>
  )
}

/**
 * Catalogue a title. The ISBN lookup fills the form and nothing else — the
 * librarian still reviews it, and typing a book in by hand always works, which
 * matters for the Indian regional-press titles neither Open Library nor Google
 * has ever heard of.
 */
function AddBookForm({ onAdded }: { onAdded: () => void }) {
  const [isbn, setIsbn] = useState('')
  const [looking, setLooking] = useState(false)
  const [title, setTitle] = useState('')
  const [authors, setAuthors] = useState('')
  const [publisher, setPublisher] = useState('')
  const [year, setYear] = useState('')
  const [copies, setCopies] = useState('1')
  const [saving, setSaving] = useState(false)

  async function onLookup() {
    if (!isbn.trim()) return
    setLooking(true)
    const { draft } = await lookupIsbn(isbn)
    setLooking(false)
    if (!draft) return toast.error('No match — type the details in instead.')
    setTitle(draft.title)
    setAuthors(draft.authors.join(', '))
    setPublisher(draft.publisher ?? '')
    setYear(draft.publication_year ? String(draft.publication_year) : '')
    toast.success('Found it. Check the details before saving.')
  }

  async function onSave() {
    if (!title.trim()) return toast.error('Enter the book title.')
    setSaving(true)

    const clean = isbn.replace(/[^0-9Xx]/g, '')
    const res = await createBook({
      title: title.trim(),
      authors: authors.split(',').map(a => a.trim()).filter(Boolean),
      publisher: publisher.trim() || null,
      publication_year: year.trim() ? Number(year) : null,
      isbn_10: clean.length === 10 ? clean : null,
      isbn_13: clean.length === 13 ? clean : null,
    })

    if (res.error) { setSaving(false); return toast.error(res.error) }

    // Catalogue and shelf in one action: a title with no copies is not a book
    // anyone can borrow.
    const n = Math.max(1, Number(copies) || 1)
    const copyRes = await addCopies(res.bookId!, n)
    setSaving(false)
    if (copyRes.error) return toast.error(`Book saved, but: ${copyRes.error}`)

    toast.success(`"${title.trim()}" added with ${n} cop${n === 1 ? 'y' : 'ies'}.`)
    setIsbn(''); setTitle(''); setAuthors(''); setPublisher(''); setYear(''); setCopies('1')
    onAdded()
  }

  return (
    <Section title="Add a book" icon={BookMarked}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="ISBN" value={isbn} onChange={setIsbn} placeholder="9780262046305" className="w-56" mono />
        <button
          type="button"
          onClick={onLookup}
          disabled={looking || !isbn.trim()}
          className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2"
        >
          {looking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Look up
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Title" value={title} onChange={setTitle} placeholder="Introduction to Algorithms" className="flex-1 min-w-[16rem]" />
        <Field label="Authors" value={authors} onChange={setAuthors} placeholder="Cormen, Leiserson" className="flex-1 min-w-[12rem]" />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Publisher" value={publisher} onChange={setPublisher} className="flex-1 min-w-[12rem]" />
        <Field label="Year" value={year} onChange={setYear} type="number" className="w-28" />
        <Field label="Copies" value={copies} onChange={setCopies} type="number" min={1} max={100} className="w-24" />
        <PrimaryButton onClick={onSave} busy={saving} disabled={!title.trim()}>
          Add to catalogue
        </PrimaryButton>
      </div>
    </Section>
  )
}

// ---------------------------------------------------------------------------

/**
 * One physical copy: what it is, where it sits, and the two things that can
 * happen to it — marked lost, or taken off the inventory.
 */
function CopyRow({ copy, busy, setBusy, onChanged }: {
  copy: LibraryCopy
  busy: string | null
  setBusy: (b: string | null) => void
  onChanged: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <BookCode code={copy.accession_number} />
      <span className={
        copy.status === 'available' ? 'text-green-600 dark:text-green-400 text-xs font-semibold'
          : copy.status === 'issued' ? 'text-blue-600 dark:text-blue-400 text-xs font-semibold'
            : 'text-red-500 text-xs font-semibold'
      }>
        {copy.status.replace('_', ' ')}
      </span>
      {copy.shelf_location && (
        <span className="text-xs text-[hsl(var(--muted-foreground))]">{copy.shelf_location}</span>
      )}
      <span className="text-xs text-[hsl(var(--muted-foreground))]">{copy.condition}</span>
      {copy.price_paise ? (
        <span className="text-xs text-[hsl(var(--muted-foreground))]">{paise(copy.price_paise)}</span>
      ) : null}

      <div className="ml-auto flex items-center gap-2">
        {copy.status === 'lost' ? (
          <Action
            id={`${copy.id}:found`}
            label="Found"
            busy={busy}
            setBusy={setBusy}
            run={() => markCopyFound(copy.id)}
            onDone={onChanged}
          />
        ) : (
          <Action
            id={`${copy.id}:lost`}
            label="Mark lost"
            busy={busy}
            setBusy={setBusy}
            run={() => markCopyLost(copy.id)}
            onDone={onChanged}
          />
        )}

        {/* Refused by the server for a copy on loan or on hold, so this stays
            visible rather than mysteriously absent — the message explains it. */}
        <Action
          id={`${copy.id}:remove`}
          label="Remove"
          icon={Trash2}
          busy={busy}
          setBusy={setBusy}
          run={() => deleteCopy(copy.id)}
          onDone={onChanged}
        />
      </div>
    </div>
  )
}
