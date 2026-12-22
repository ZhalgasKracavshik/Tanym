-- Private city submissions. Keep existing ownership checks, admin MFA and
-- the existing private bucket. Only a review can change points or status.
alter table public.portfolio_achievements add column review_note text;

-- The old SELECT policy also includes all approved entries. The restrictive
-- policy applies to the security_invoker activity feed as well as the table.
create policy "city records are personal"
  on public.portfolio_achievements as restrictive for select to authenticated
  using (
    student_id = (select auth.uid())
    or (not (select public.admin_without_mfa()) and exists (
      select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin'
    ))
  );

revoke insert, update on public.portfolio_achievements from public, anon, authenticated;
grant insert (student_id,title,description,category,level,place,happened_on,organizer,proof_path,proof_url)
  on public.portfolio_achievements to authenticated;
grant update (status,review_note) on public.portfolio_achievements to authenticated;
grant select (review_note) on public.portfolio_achievements to authenticated;

-- A declined submission may be corrected. A live submission cannot be
-- counted twice, including two concurrent submissions of the same form.
create unique index portfolio_one_active_title
  on public.portfolio_achievements (student_id,happened_on,lower(regexp_replace(btrim(title), '[[:space:]]+', ' ', 'g')))
  where status in ('approved','pending');
create unique index portfolio_one_proof
  on public.portfolio_achievements (proof_path) where proof_path is not null;
create index portfolio_pending_queue on public.portfolio_achievements (created_at) where status='pending';

create function public.city_submission_rules()
returns trigger language plpgsql security invoker set search_path = ''
as $body$
declare
  actor uuid := auth.uid();
  base integer;
begin
  if actor is null then raise insufficient_privilege; end if;
  if tg_op = 'INSERT' then
    if new.student_id is distinct from actor or new.status <> 'pending' or new.points <> 0
       or new.reviewed_at is not null or new.reviewed_by is not null or new.review_note is not null
       or not exists (select 1 from public.profiles where id=actor and role='student') then
      raise insufficient_privilege;
    end if;
    new.title := btrim(new.title);
    if length(new.title) not between 3 and 140 or length(new.description)>600
       or length(new.organizer)>120
       or new.happened_on not between date '2000-01-01' and (now() at time zone 'Asia/Almaty')::date
       or new.category not in ('academy','science','tech','arts','sport','eco','volunteer')
       or (new.proof_url is null and new.proof_path is null)
       or (new.proof_url is not null and
           (length(new.proof_url)>1000 or new.proof_url !~ '^https://[^[:space:]/@?#]+([/?#][^[:space:]]*)?$')) then
      raise check_violation;
    end if;
    if new.proof_path is not null and (
        new.proof_path !~ ('^' || actor::text || '/city/[0-9a-f-]{36}\.(jpg|png|pdf|webp)$')
        or not exists (
          select 1 from storage.objects obj
          where obj.bucket_id = 'achievement-proofs' and obj.name = new.proof_path
            and obj.owner_id = actor::text and (obj.metadata->>'size')::bigint between 1 and 4194304
            and obj.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp','application/pdf')
        )
    ) then raise check_violation; end if;

    perform pg_advisory_xact_lock(hashtextextended(actor::text, 112));
    if (select count(*) from public.portfolio_achievements where student_id=actor and status='pending') >= 10 then
      raise exception 'city_pending_limit';
    end if;
    return new;
  end if;

  if public.admin_without_mfa() or not exists (
      select 1 from public.profiles where id=actor and role='admin'
    ) then raise insufficient_privilege; end if;
  if old.status <> 'pending' or new.status not in ('approved','rejected') then
    raise check_violation;
  end if;
  new.reviewed_by := actor;
  new.reviewed_at := now();
  if new.status='approved' then
    -- Mirrors achievementPoints() in src/lib/portfolio.ts, including the
    -- rounding for city-level second place and lower levels.
    base := case old.level when 'school' then 5 when 'city' then 10 when 'region' then 20
            when 'national' then 80 when 'international' then 150 end;
    new.points := case old.place when 'first' then base when 'second' then base * 7 / 10
                  when 'third' then base / 2 when 'participant' then base / 5 end;
    new.review_note := null;
  else
    new.review_note := btrim(new.review_note);
    if new.review_note is null or length(new.review_note) not between 3 and 400 then
      raise check_violation;
    end if;
    new.points := 0;
  end if;
  return new;
end
$body$;
revoke execute on function public.city_submission_rules() from public, anon, authenticated;
create trigger city_submission_rules before insert or update of status, review_note
  on public.portfolio_achievements for each row execute function public.city_submission_rules();

-- Transactional compensation for a successful upload followed by a refused
-- submission. Never allow the owner to replace/delete proof after submission.
create policy "owner cleans up unlinked city proofs"
  on storage.objects for delete to authenticated using (
    bucket_id='achievement-proofs'
    and owner_id=(select auth.uid())::text
    and name like ((select auth.uid())::text || '/city/%')
    and not exists (
      select 1 from public.portfolio_achievements a where a.proof_path=storage.objects.name
    )
  );
