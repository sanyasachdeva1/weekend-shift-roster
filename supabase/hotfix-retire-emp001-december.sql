-- Retire EMP001 and make the approved minimum-change December roster adjustment.
-- Historical roster and audit records are intentionally retained.
begin;

do $$
declare
  prior_name text;
  prior_user_id uuid;
  prior_roster jsonb;
  updated_roster jsonb;
  updated_assignments jsonb := '[]'::jsonb;
  item jsonb;
  updated_assigned jsonb;
  updated_overrides jsonb;
  replacement_saved_at timestamptz;
begin
  select full_name, user_id into prior_name, prior_user_id
  from public.team_members
  where employee_code = 'EMP001';

  select roster into prior_roster
  from public.rosters
  where roster_month = date '2026-12-01'
  for update;

  if prior_roster is null then
    raise exception 'December 2026 roster was not found';
  end if;

  select s.saved_at into replacement_saved_at
  from public.submissions s
  join public.team_members t on t.id = s.employee_id
  where t.employee_code = 'EMP020'
    and s.roster_month = date '2026-12-01';

  for item in select value from jsonb_array_elements(prior_roster->'assignments')
  loop
    updated_assigned := coalesce(item->'assigned', '[]'::jsonb) - 'EMP001';
    updated_overrides := coalesce(item->'overrides', '[]'::jsonb);

    if item->>'date' = '2026-12-06' then
      updated_assigned := updated_assigned || jsonb_build_array('EMP021');
    elsif item->>'date' = '2026-12-26' then
      updated_assigned := updated_assigned || jsonb_build_array('EMP020');
      updated_overrides := updated_overrides || jsonb_build_array(jsonb_build_object(
        'name', 'EMP020',
        'reason', 'Team departure replacement NA override',
        'submittedAt', replacement_saved_at
      ));
    end if;

    updated_assignments := updated_assignments || jsonb_build_array(
      jsonb_set(jsonb_set(item, '{assigned}', updated_assigned), '{overrides}', updated_overrides)
    );
  end loop;

  updated_roster := jsonb_set(prior_roster, '{assignments}', updated_assignments);
  updated_roster := jsonb_set(updated_roster, '{status}', '"needs-review"'::jsonb);
  updated_roster := jsonb_set(updated_roster, '{warnings}', jsonb_build_array(
    '2026-12-06: Shreya Jain assigned by availability override',
    '2026-12-26: Anmol Singh, Shreya Jain, Swetha Lakshme Sridharan assigned by availability override',
    '2026-12-27: Phiravin Arulmozhi, Sai Amrutha assigned by availability override'
  ));
  updated_roster := updated_roster || jsonb_build_object(
    'adjustedAt', now(),
    'adjustedBy', 'Roster admin',
    'adjustmentReason', 'EMP001 removed from active team; minimum-change December replacements applied'
  );

  update public.rosters
  set roster = updated_roster,
      status = 'needs-review',
      generated_at = now()
  where roster_month = date '2026-12-01';

  update public.team_members
  set active = false,
      user_id = null,
      full_name = null
  where employee_code = 'EMP001';

  delete from public.employee_access_codes
  where employee_code = 'EMP001';

  insert into public.admin_access_codes(admin_name, salt, code_hash, active)
  values(
    'Harish Kumar Thirumurugasakthivel',
    '9dd676a49b66f766',
    '74e40b465bf2a54b05522406874df335bfa8858f0209ce918abea6ee7047bf96',
    true
  )
  on conflict(admin_name) do update
  set salt = excluded.salt,
      code_hash = excluded.code_hash,
      active = true,
      updated_at = now();

  if prior_user_id is not null then
    update public.profiles
    set active = false
    where user_id = prior_user_id;
  end if;

  if prior_name is not null then
    update public.admin_access_codes
    set active = false,
        updated_at = now()
    where admin_name = prior_name;
  end if;

  insert into public.audit_log(actor_name, action, details, before_data, after_data)
  values(
    'Roster admin',
    'TEAM_MEMBER_RETIRED_AND_ROSTER_ADJUSTED',
    'EMP001 retired; December 6 reassigned to EMP021 and December 26 reassigned to EMP020',
    prior_roster,
    updated_roster
  );
end
$$;

create or replace function public.open_verify_admin_access(p_admin_name text, p_access_code text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return public.verify_admin_access(p_admin_name, p_access_code);
end
$$;

grant execute on function public.open_verify_admin_access(text, text) to anon, authenticated;

commit;
