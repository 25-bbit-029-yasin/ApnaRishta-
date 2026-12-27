create or replace function public.protect_profile_fields() returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.status := 'approved';
      new.is_demo := false;
      new.data := new.data - 'isFeatured';
    else
      new.status := old.status;
      new.is_demo := old.is_demo;
      new.data := (new.data - 'isFeatured') ||
        case when old.data ? 'isFeatured' then jsonb_build_object('isFeatured', old.data -> 'isFeatured') else '{}'::jsonb end;
      -- a finished rishta can only be reopened by the admin
      if old.data ->> 'rishtaDone' = 'true' then
        new.data := new.data || jsonb_build_object('rishtaDone', true, 'doneAt', old.data -> 'doneAt');
      end if;
    end if;
  end if;
  return new;
end $$;
