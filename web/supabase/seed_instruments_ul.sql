begin;

-- Fix operator precedence bug in private.set_calibration_due_date()
create or replace function private.set_calibration_due_date()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_months integer;
begin
  select interval_months into v_months from public.instruments where company_id=new.company_id and id=new.instrument_id;
  if v_months is null then raise exception 'Instrument not found'; end if;
  new.due_date := (new.calibration_date + make_interval(months=>v_months))::date;
  return new;
end;
$$;
revoke all on function private.set_calibration_due_date() from public,anon,authenticated;

with data (
  code, name, instrument_type, make, serial_number, location,
  measurement_range, resolution, interval_months,
  calibration_date, due_date, certificate, agency, remarks
) as (
  values
    ('BIC-MI-0001', 'VERNIER CALIPER', 'Vernier Caliper', 'MITUTOYO', 'A25011681', 'QC LAB',
     '0-200 MM', '0.01', 12, date '2026-07-14', date '2027-07-13', 'CMTIRC/26/07/027-A', 'CMTI LAB', 'Calibration Method: IS 16491'),
    ('BIC-MI-0002', 'POINT MICROMETER', 'Micrometer', 'INSIZE', '220647953 R', 'QC LAB',
     '0-25 MM', '0.01', 12, date '2026-07-14', date '2027-07-13', 'C2600166MCH0001', 'RAJKOT METLAB', ''),
    ('BIC-MI-0003', 'HYGROMETER', 'Other', 'HTC-1', 'THM-01', 'QC LAB',
     '(-10 TO 50 %RH) & 0 TO 99°C', '1 % RH & 0.1°C', 12, date '2026-07-24', date '2027-07-23', '26070836', 'J2K LLP', 'Calibration Method: NABL 129'),
    ('BIC-MI-0004', 'DIGITAL TEMP. CONTROLLER', 'Other', 'SUB ZERO', 'TC-01', 'QC LAB',
     '(-40 TO 100)', '(-40)', 12, date '2026-07-14', date '2027-07-13', '26070510', 'J2K LLP', 'Calibration Method: DIRECT METHOD'),
    ('BIC-MI-0005', 'THERMOMETER', 'Thermometer', '', 'TM-01', 'QC LAB',
     '(-10 TO 110°C)', '1°C', 12, date '2026-07-14', date '2027-07-13', '26070509', 'J2K LLP', 'Calibration Method: COMPARISON'),
    ('BIC-MI-0006', 'HYDROMETER', 'Other', 'LEIMCO', 'NM/ 154296', 'QC LAB',
     '1 TO 2 SP. GR.', '0.01 SP. GR.', 12, date '2026-07-14', date '2027-07-13', 'ATL/MV/140726/001', 'ACCUTRACE', 'Calibration Method: COMPARISON')
),
upserted_instruments as (
  insert into public.instruments (
    company_id, code, name, instrument_type, make, serial_number,
    measurement_range, resolution, location, owner,
    last_calibration_date, due_date, interval_months,
    agency, certificate, condition, remarks, active
  )
  select
    '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001'::uuid,
    d.code, d.name, d.instrument_type, d.make, d.serial_number,
    d.measurement_range, d.resolution, d.location, '',
    d.calibration_date, d.due_date, d.interval_months,
    d.agency, d.certificate, 'In Use', d.remarks, true
  from data d
  on conflict (company_id, code) do update set
    name = excluded.name,
    instrument_type = excluded.instrument_type,
    make = excluded.make,
    serial_number = excluded.serial_number,
    measurement_range = excluded.measurement_range,
    resolution = excluded.resolution,
    location = excluded.location,
    last_calibration_date = excluded.last_calibration_date,
    due_date = excluded.due_date,
    interval_months = excluded.interval_months,
    agency = excluded.agency,
    certificate = excluded.certificate,
    condition = excluded.condition,
    remarks = excluded.remarks,
    active = true,
    updated_at = now()
  returning company_id, id, code
)
insert into public.calibration_records (
  company_id, instrument_id, calibration_date, result, due_date, agency, certificate, remarks
)
select
  i.company_id,
  i.id,
  d.calibration_date,
  'Pass',
  d.due_date,
  d.agency,
  d.certificate,
  d.remarks
from upserted_instruments i
join data d on d.code = i.code
where not exists (
  select 1
  from public.calibration_records cr
  where cr.company_id = i.company_id
    and cr.instrument_id = i.id
    and cr.calibration_date = d.calibration_date
    and cr.certificate = d.certificate
);

commit;
