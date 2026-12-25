create table shop(id int primary key default 1 check(id=1), name text not null default 'Smart Barber Shop', address text not null default '', opens time not null default '09:00', closes time not null default '21:00', tz text not null default 'Asia/Kolkata');
insert into shop default values;
create table services(id serial primary key, name text not null, minutes int not null check(minutes>0), active bool not null default true);
insert into services(name,minutes) values('Haircut',20),('Beard Trim',10),('Haircut + Beard',30);
create table tokens(id uuid primary key default gen_random_uuid(), day date not null, no int not null, name text not null, phone text not null, service_id int not null references services, status text not null default 'waiting' check(status in('waiting','called','serving','done','skipped','cancelled')), called_at timestamptz, created_at timestamptz not null default now(), unique(day,no));
create unique index one_in_chair on tokens(day) where status in('called','serving');
create unique index one_per_phone on tokens(day,phone) where status in('waiting','called','serving');
create table admins(user_id uuid primary key references auth.users on delete cascade);
alter table shop enable row level security;
alter table services enable row level security;
alter table tokens enable row level security;
alter table admins enable row level security;

create function today() returns date language sql stable security definer set search_path=public as $$ select (now() at time zone tz)::date from shop $$;

create function book(p_name text,p_phone text,p_service int) returns uuid language plpgsql security definer set search_path=public as $$
declare s shop; d date; t time; r uuid; ph text := regexp_replace(p_phone,'\D','','g');
begin
 perform pg_advisory_xact_lock(1);
 select * into s from shop; d := today(); t := (now() at time zone s.tz)::time;
 if t<s.opens or t>s.closes then raise exception 'The shop is closed right now'; end if;
 if length(ph)=12 and ph like '91%' then ph := substr(ph,3); end if;
 if ph !~ '^[6-9]\d{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
 if coalesce(length(trim(p_name)),0) not between 2 and 40 then raise exception 'Enter your name'; end if;
 if not exists(select 1 from services where id=p_service and active) then raise exception 'Choose a service'; end if;
 if exists(select 1 from tokens where day=d and phone=ph and status in('waiting','called','serving')) then raise exception 'This number already has a token. Open your tracking link'; end if;
 if (select count(*) from tokens where day=d and phone=ph)>=3 or (select count(*) from tokens where created_at>now()-interval '1 minute')>=20 then raise exception 'Too many requests. Please ask at the counter'; end if;
 insert into tokens(day,no,name,phone,service_id) select d,coalesce(max(no),0)+1,trim(p_name),ph,p_service from tokens where day=d returning id into r;
 return r;
end $$;

create function status(p_id uuid default null) returns json language sql stable security definer set search_path=public as $$
 select json_build_object(
 'shop',(select row_to_json(shop) from shop),
 'services',(select json_agg(x order by id) from services x where active),
 'serving',(select no from tokens where day=today() and status in('called','serving')),
 'token',(select json_build_object('no',m.no,'status',case when m.day<today() then 'expired' else m.status end,'called_at',m.called_at,
   'ahead',(select count(*) from tokens a where a.day=m.day and (a.status in('called','serving') and a.id<>m.id or a.status='waiting' and a.no<m.no)),
   'wait',(select coalesce(sum(v.minutes),0) from tokens a join services v on v.id=a.service_id where a.day=m.day and (a.status in('called','serving') and a.id<>m.id or a.status='waiting' and a.no<m.no)))
  from tokens m where m.id=p_id)) $$;

create function cancel(p_id uuid) returns void language sql security definer set search_path=public as $$
 update tokens set status='cancelled' where id=p_id and status in('waiting','called') $$;

create function is_admin() returns bool language sql stable security definer set search_path=public as $$ select exists(select 1 from admins where user_id=auth.uid()) $$;

create function admin_queue() returns json language plpgsql security definer set search_path=public as $$
begin
 if not is_admin() then raise exception 'Not authorised'; end if;
 return (select coalesce(json_agg(json_build_object('id',t.id,'no',t.no,'name',t.name,'phone',t.phone,'service',v.name,'minutes',v.minutes,'status',t.status) order by t.no),'[]') from tokens t join services v on v.id=t.service_id where day=today());
end $$;

create function admin_act(p_action text,p_id uuid default null) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_admin() then raise exception 'Not authorised'; end if;
 perform pg_advisory_xact_lock(1);
 if p_action='next' then
  if exists(select 1 from tokens where day=today() and status in('called','serving')) then raise exception 'Complete or skip the current customer first'; end if;
  update tokens set status='called',called_at=now() where id=(select id from tokens where day=today() and status='waiting' order by no limit 1);
 elsif p_action='start' then update tokens set status='serving' where id=p_id and status='called';
 elsif p_action='complete' then update tokens set status='done' where id=p_id and status='serving';
 elsif p_action='recall' then update tokens set called_at=now() where id=p_id and status='called';
 elsif p_action='skip' then update tokens set status='skipped' where id=p_id and status in('waiting','called');
 elsif p_action='cancel' then update tokens set status='cancelled' where id=p_id and status in('waiting','called','serving');
 end if;
end $$;
