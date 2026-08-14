-- Apply to an existing Supabase project to move a weekend 15th opening
-- to the following Monday at 11:00 AM IST.

create or replace function public.save_my_availability(p_employee_code text,p_month text,p_na_dates text[]) returns void language plpgsql security definer set search_path=public as $$
declare member team_members; month_date date:=(p_month||'-01')::date; current_ist timestamp:=(now() at time zone 'Asia/Kolkata'); today_ist date:=current_ist::date; opening_ist timestamp; window_minute numeric; prior jsonb;
begin
  member:=current_member();
  if member.id is null or member.employee_code<>p_employee_code then raise exception 'Cannot save another employee account'; end if;
  opening_ist:=date_trunc('month',current_ist)+interval '14 days 11 hours';
  if extract(isodow from opening_ist)=6 then opening_ist:=opening_ist+interval '2 days'; elsif extract(isodow from opening_ist)=7 then opening_ist:=opening_ist+interval '1 day'; end if;
  window_minute:=((extract(day from current_ist)-1)*24*60)+(extract(hour from current_ist)*60)+extract(minute from current_ist);
  if current_ist < opening_ist or window_minute >= (((28-1)*24*60)+(19*60)) or month_date<>date_trunc('month',today_ist+interval '1 month')::date then raise exception 'Submission window is closed'; end if;
  select coalesce(jsonb_agg(na_date order by na_date),'[]') into prior from availability where employee_id=member.id and roster_month=month_date;
  delete from availability where employee_id=member.id and roster_month=month_date;
  insert into availability(employee_id,roster_month,na_date) select member.id,month_date,x::date from unnest(p_na_dates)x;
  insert into submissions(employee_id,roster_month) values(member.id,month_date) on conflict(employee_id,roster_month) do update set saved_at=now();
  insert into audit_log(actor_id,actor_code,actor_name,action,details,before_data,after_data)
  values(auth.uid(),member.employee_code,member.full_name,'AVAILABILITY_SAVED','Availability saved for '||p_month,prior,to_jsonb(p_na_dates));
end $$;

create or replace function public.open_save_availability(p_employee_code text,p_access_code text,p_month text,p_na_dates text[]) returns void language plpgsql security definer set search_path=public as $$
declare member team_members; month_date date:=(p_month||'-01')::date; current_ist timestamp:=(now() at time zone 'Asia/Kolkata'); today_ist date:=current_ist::date; opening_ist timestamp; window_minute numeric; prior jsonb;
begin
  member:=verify_employee_access(p_employee_code,p_access_code);
  opening_ist:=date_trunc('month',current_ist)+interval '14 days 11 hours';
  if extract(isodow from opening_ist)=6 then opening_ist:=opening_ist+interval '2 days'; elsif extract(isodow from opening_ist)=7 then opening_ist:=opening_ist+interval '1 day'; end if;
  window_minute:=((extract(day from current_ist)-1)*24*60)+(extract(hour from current_ist)*60)+extract(minute from current_ist);
  if current_ist < opening_ist or window_minute >= (((28-1)*24*60)+(19*60)) or month_date<>date_trunc('month',today_ist+interval '1 month')::date then raise exception 'Submission window is closed'; end if;
  if exists(select 1 from unnest(p_na_dates)x where extract(isodow from x::date) not in (6,7) or x::date < month_date or x::date >= month_date + interval '1 month') then raise exception 'Only weekend dates in the roster month are allowed'; end if;
  select coalesce(jsonb_agg(na_date order by na_date),'[]') into prior from availability where employee_id=member.id and roster_month=month_date;
  delete from availability where employee_id=member.id and roster_month=month_date;
  insert into availability(employee_id,roster_month,na_date) select member.id,month_date,x::date from unnest(p_na_dates)x;
  insert into submissions(employee_id,roster_month) values(member.id,month_date) on conflict(employee_id,roster_month) do update set saved_at=now();
  insert into audit_log(actor_code,actor_name,action,details,before_data,after_data)
  values(member.employee_code,member.full_name,'AVAILABILITY_SAVED','Availability saved for '||p_month,prior,to_jsonb(p_na_dates));
end $$;
