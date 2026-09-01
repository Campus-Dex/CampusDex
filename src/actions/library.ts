'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'

export type IssuedBook = {
  id: string
  book_title: string
  issued_on: string
  due_on: string
}

/** Books the signed-in student is currently holding. RLS scopes this to them. */
export async function fetchMyIssuedBooks(): Promise<IssuedBook[]> {
  const user = await getSessionUser()
  if (!user) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('library_issues')
    .select('id, book_title, issued_on, due_on')
    .eq('student_id', user.id)
    .is('returned_on', null)
    .order('due_on', { ascending: true })

  return (data || []) as IssuedBook[]
}
