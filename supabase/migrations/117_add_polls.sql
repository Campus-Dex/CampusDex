-- Migration to add poll columns to posts table and create poll_votes table
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS poll_options text[];

CREATE TABLE IF NOT EXISTS public.poll_votes (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    post_id uuid REFERENCES public.posts(id) ON DELETE CASCADE NOT NULL,
    user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    option_index integer NOT NULL,
    created_at timestamptz DEFAULT now(),
    UNIQUE(post_id, user_id)
);

-- Enable RLS on poll_votes
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

-- RLS Policies for poll_votes
DROP POLICY IF EXISTS "Anyone can view poll votes" ON public.poll_votes;
CREATE POLICY "Anyone can view poll votes" ON public.poll_votes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can vote" ON public.poll_votes;
CREATE POLICY "Authenticated users can vote" ON public.poll_votes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can change their vote" ON public.poll_votes;
CREATE POLICY "Users can change their vote" ON public.poll_votes FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can retract their vote" ON public.poll_votes;
CREATE POLICY "Users can retract their vote" ON public.poll_votes FOR DELETE USING (auth.uid() = user_id);
