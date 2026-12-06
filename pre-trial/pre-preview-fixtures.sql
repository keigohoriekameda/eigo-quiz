-- Run after the dedicated schema and the three confirmed synthetic Auth users exist.
begin;

do $$
begin
  if not exists (select 1 from public.eigo_pre_environment where pilot = 'pre-first40') then
    raise exception 'The dedicated Pre pilot schema is required';
  end if;
  if (select count(*) from auth.users
      where email in ('pilot-student-01@pre-pilot.example.test',
                      'pilot-student-02@pre-pilot.example.test',
                      'pilot-teacher@pre-pilot.example.test')
        and email_confirmed_at is not null) <> 3 then
    raise exception 'Create and confirm the three synthetic Auth users first';
  end if;
end;
$$;

insert into public.products (product_code, name)
values ('eigo-pre-pilot', '英単語2500マスター Pre 試用')
on conflict (product_code) do nothing;

insert into public.profiles (id, login_id, display_name, user_type)
select id, split_part(email, '@', 1),
  case email when 'pilot-student-01@pre-pilot.example.test' then '試用生徒01' else '試用生徒02' end,
  'student'
from auth.users
where email in ('pilot-student-01@pre-pilot.example.test', 'pilot-student-02@pre-pilot.example.test')
on conflict (id) do nothing;

insert into public.user_product_access (user_id, product_id)
select id, 'eigo-pre-pilot'
from auth.users
where email in ('pilot-student-01@pre-pilot.example.test', 'pilot-student-02@pre-pilot.example.test')
on conflict (user_id, product_id) do nothing;

insert into public.admin_users (id, display_name)
select id, '試用教員'
from auth.users
where email = 'pilot-teacher@pre-pilot.example.test'
on conflict (id) do nothing;

commit;
