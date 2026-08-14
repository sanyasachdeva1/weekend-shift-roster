-- Activate Lakshmi R for September 2026 NA collection.
-- This does not modify any existing August roster, saved NA dates, swap requests, or history.

update public.team_members
set full_name = 'Lakshmi R',
    coverage_group = 'basic',
    active = true
where employee_code = 'EMP009';

insert into public.employee_access_codes(employee_code, salt, code_hash)
values ('EMP009', 'bbae8459da0a0653', '3fd9c074f7cc162e3094d426ba8efb815fa6a2c668c6ff66233aab994122a82b')
on conflict(employee_code)
do update set salt = excluded.salt,
              code_hash = excluded.code_hash,
              updated_at = now();
