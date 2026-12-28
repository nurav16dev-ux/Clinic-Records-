-- Clinic Records - easy-to-read lists in Supabase (Table Editor, left side)
-- Run once: Supabase -> SQL Editor -> New query -> paste everything -> Run. Safe to run again.
-- These are read-only "views": they only show the records in neat columns, they store nothing.
-- security_invoker = on: the same access rules apply (Dental logins see only dental, etc.).
-- Removed entries are left out. "practice" = yes for made-up Demo records.

create or replace view public.dental_patients with (security_invoker = on) as
select (data->>'regNo') as reg_no, data->>'name' as name, data->>'phone' as phone, data->>'age' as age,
       data->>'gender' as gender, data->>'session' as session, (data->>'createdAt')::date as added_on,
       case when (data->>'demo')::boolean then 'yes' else '' end as practice
from public.records where key like 'patients:%' and not deleted
order by (data->>'createdAt') desc;

create or replace view public.dental_opd with (security_invoker = on) as
select nullif(r.data->>'date', '')::date as date, r.data->>'session' as session, p.data->>'regNo' as reg_no, p.data->>'name' as patient,
       d.data->>'name' as doctor, nullif(r.data->>'amount', '')::numeric as amount, r.data->>'payment' as payment,
       r.data->>'description' as note, case when (r.data->>'demo')::boolean then 'yes' else '' end as practice
from public.records r
left join public.records p on p.key = 'patients:' || (r.data->>'patientId')
left join public.records d on d.key = 'doctors:' || (r.data->>'doctorId')
where r.key like 'opd:%' and not r.deleted and coalesce((r.data->>'removed')::boolean, false) = false
order by 1 desc, r.data->>'createdAt' desc;

create or replace view public.dental_treatments with (security_invoker = on) as
select nullif(r.data->>'date', '')::date as date, r.data->>'session' as session, p.data->>'regNo' as reg_no, p.data->>'name' as patient,
       d.data->>'name' as doctor, r.data->>'description' as treatment, nullif(r.data->>'amount', '')::numeric as paid,
       nullif(r.data->>'charge', '')::numeric as full_charge, r.data->>'payment' as payment,
       case when (r.data->>'balancePay')::boolean then 'yes' else '' end as balance_payment,
       case when (r.data->>'demo')::boolean then 'yes' else '' end as practice
from public.records r
left join public.records p on p.key = 'patients:' || (r.data->>'patientId')
left join public.records d on d.key = 'doctors:' || (r.data->>'doctorId')
where r.key like 'treatments:%' and not r.deleted and coalesce((r.data->>'removed')::boolean, false) = false
order by 1 desc, r.data->>'createdAt' desc;

create or replace view public.dental_lab_tests with (security_invoker = on) as
select nullif(data->>'date', '')::date as date, data->>'labNo' as lab_no, data->>'sid' as sid_no, data->>'name' as name,
       data->>'age' as age, data->>'gender' as gender, data->>'phone' as phone, data->>'test' as test, data->>'refBy' as ref_by,
       nullif(data->>'amount', '')::numeric as amount, data->>'payment' as payment,
       case when (data->>'demo')::boolean then 'yes' else '' end as practice
from public.records where key like 'tests:%' and not deleted and coalesce((data->>'removed')::boolean, false) = false
order by 1 desc, data->>'createdAt' desc;

create or replace view public.dental_expenses with (security_invoker = on) as
select nullif(data->>'date', '')::date as date, data->>'voucherNo' as voucher_no, data->>'description' as description,
       nullif(data->>'amount', '')::numeric as amount, case when (data->>'demo')::boolean then 'yes' else '' end as practice
from public.records where key like 'expenses:%' and not deleted and coalesce((data->>'removed')::boolean, false) = false
order by 1 desc, data->>'createdAt' desc;

create or replace view public.dental_doctors with (security_invoker = on) as
select data->>'name' as name, data->>'phone' as phone, data->>'session' as session,
       case when coalesce((data->>'active')::boolean, true) then 'yes' else 'no' end as active
from public.records where key like 'doctors:%' and not deleted
order by data->>'session', data->>'name';

create or replace view public.vision_opd with (security_invoker = on) as
select nullif(data->>'date', '')::date as date, data->>'regNo' as reg_no, data->>'name' as name, data->>'age' as age,
       data->>'gender' as gender, data->>'phone' as phone, data->>'visitType' as case_type,
       case when (data->>'coupon')::boolean then 'yes' else '' end as coupon,
       nullif(data->>'amount', '')::numeric as amount, data->>'payment' as payment, data->>'note' as note,
       case when (data->>'demo')::boolean then 'yes' else '' end as practice
from public.records where key like 'vision.opd:%' and not deleted and coalesce((data->>'removed')::boolean, false) = false
order by 1 desc, data->>'createdAt' desc;

create or replace view public.vision_glasses_orders with (security_invoker = on) as
select nullif(g.data->>'date', '')::date as date, g.data->>'orderNo' as order_no, g.data->>'name' as name, g.data->>'phone' as phone,
       g.data->>'details' as details, nullif(g.data->>'charge', '')::numeric as total,
       nullif(g.data->>'amount', '')::numeric + coalesce(b.paid_later, 0) as paid,
       nullif(g.data->>'charge', '')::numeric - nullif(g.data->>'amount', '')::numeric - coalesce(b.paid_later, 0) as balance,
       nullif(g.data->>'deliveryDate', '') as delivery_date,
       case when (g.data->>'delivered')::boolean then 'yes' else 'no' end as delivered,
       case when (g.data->>'demo')::boolean then 'yes' else '' end as practice
from public.records g
left join (
  select data->>'balanceFor' as order_id, sum(nullif(data->>'amount', '')::numeric) as paid_later
  from public.records where key like 'vision.glasses:%' and not deleted and data->>'balanceFor' is not null
    and coalesce((data->>'removed')::boolean, false) = false
  group by 1
) b on b.order_id = g.data->>'id'
where g.key like 'vision.glasses:%' and not g.deleted and g.data->>'balanceFor' is null
  and coalesce((g.data->>'removed')::boolean, false) = false
order by 1 desc, g.data->>'createdAt' desc;

create or replace view public.vision_expenses with (security_invoker = on) as
select nullif(data->>'date', '')::date as date, data->>'description' as description, nullif(data->>'amount', '')::numeric as amount,
       case when (data->>'demo')::boolean then 'yes' else '' end as practice
from public.records where key like 'vision.expenses:%' and not deleted and coalesce((data->>'removed')::boolean, false) = false
order by 1 desc, data->>'createdAt' desc;

-- Nobody without a login can read these lists
revoke all on public.dental_patients, public.dental_opd, public.dental_treatments, public.dental_lab_tests,
  public.dental_expenses, public.dental_doctors, public.vision_opd, public.vision_glasses_orders, public.vision_expenses from anon;
grant select on public.dental_patients, public.dental_opd, public.dental_treatments, public.dental_lab_tests,
  public.dental_expenses, public.dental_doctors, public.vision_opd, public.vision_glasses_orders, public.vision_expenses to authenticated;
