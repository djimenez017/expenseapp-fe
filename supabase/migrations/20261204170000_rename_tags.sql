-- Let a person rename their own tags.
-- Run this in the Supabase SQL editor after the earlier migrations.

grant update (name) on public.tags to authenticated;

create policy "Users rename their own tags"
  on public.tags
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
