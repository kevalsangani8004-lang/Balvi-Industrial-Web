begin;

with incoming (part_no, dimensions) as (
  values
    -- SNW Lock Nut Finish Size (17 items; crossed-out N-05..N-14 and N-44 skipped)
    ('AN-15', '98.55 x 71.81 x 15.34'),
    ('AN-16', '105.69 x 76.99 x 15.34'),
    ('AN-17', '112.04 x 82.15 x 16.13'),
    ('AN-18', '118.39 x 86.90 x 17.73'),
    ('AN-19', '125.55 x 92.05 x 18.52'),
    ('AN-20', '131.9 x 96.83 x 19.3'),
    ('AN-21', '138.25 x 102.01 x 19.3'),
    ('AN-22', '145.39 x 107.17 x 20.09'),
    ('AN-24', '155.7 x 117.10 x 20.9'),
    ('AN-26', '171.58 x 127.00 x 22.48'),
    ('AN-28', '180.31 x 136.94 x 24.08'),
    ('AN-30', '195.4 x 146.87 x 24.87'),
    ('AN-32', '204.93 x 155.58 x 26.44'),
    ('AN-34', '219.99 x 165.11 x 27.25'),
    ('AN-36', '230.33 x 175.44 x 28.04'),
    ('AN-38', '240.64 x 185.76 x 28.83'),
    ('AN-40', '250.16 x 195.28 x 30.43'),
    -- KM Lock Nut Finish Size (32 items)
    ('KM 5', '38 x 23.5 x 7'),
    ('KM 6', '45 x 28.5 x 7'),
    ('KM 7', '52 x 33.5 x 8'),
    ('KM 8', '58 x 38.5 x 9'),
    ('KM 9', '65 x 43.5 x 10'),
    ('KM 10', '70 x 48.5 x 11'),
    ('KM 11', '75 x 53 x 11'),
    ('KM 12', '80 x 58 x 11'),
    ('KM 13', '85 x 63 x 12'),
    ('KM 14', '92 x 68 x 12'),
    ('KM 15', '98 x 73 x 13'),
    ('KM 16', '105 x 78 x 15'),
    ('KM 17', '110 x 83 x 16'),
    ('KM 18', '120 x 88 x 16'),
    ('KM 19', '125 x 93 x 17'),
    ('KM 20', '130 x 98 x 18'),
    ('KM 21', '140 x 103 x 18'),
    ('KM 22', '145 x 108 x 19'),
    ('KM 23', '150 x 113 x 19'),
    ('KM 24', '155 x 118 x 20'),
    ('KM 25', '160 x 123 x 21'),
    ('KM 26', '165 x 128 x 21'),
    ('KM 27', '175 x 133 x 22'),
    ('KM 28', '180 x 138 x 22'),
    ('KM 29', '190 x 143 x 24'),
    ('KM 30', '195 x 148 x 24'),
    ('KM 31', '200 x 152 x 25'),
    ('KM 32', '210 x 157 x 25'),
    ('KM 34', '220 x 167 x 26'),
    ('KM 36', '230 x 177 x 27'),
    ('KM 38', '240 x 187 x 28'),
    ('KM 40', '250 x 197 x 29'),
    -- HM Lock Nut Finish Size (8 items)
    ('HM 3044', '260 x 216 x 30'),
    ('HM 44 T', '280 x 216 x 32'),
    ('HM 3048', '290 x 236 x 34'),
    ('HM 48 T', '300 x 236 x 34'),
    ('HM 3052', '310 x 256 x 34'),
    ('HM 3056', '330 x 276 x 38'),
    ('HM 52 T', '330 x 256 x 36'),
    ('HM 56 T', '350 x 276 x 38'),
    -- KML Lock Nut Finish Size (9 items)
    ('KML 24', '145 x 118 x 20'),
    ('KML 26', '155 x 128 x 21'),
    ('KML 28', '165 x 138 x 22'),
    ('KML 30', '180 x 148 x 24'),
    ('KML 32', '190 x 157 x 25'),
    ('KML 34', '200 x 167 x 26'),
    ('KML 36', '210 x 177 x 27'),
    ('KML 38', '220 x 187 x 28'),
    ('KML 40', '240 x 197 x 29')
),
base as (
  select coalesce(max(substring(code from '^BIC-FP-([0-9]+)$')::bigint), 0) as max_no
  from public.finished_products
  where company_id = '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001'::uuid
),
to_insert as (
  select
    i.part_no,
    i.dimensions,
    row_number() over () as rn
  from incoming i
  where not exists (
    select 1 from public.finished_products fp
    where fp.company_id = '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001'::uuid
      and upper(trim(fp.part_no)) = upper(trim(i.part_no))
  )
)
insert into public.finished_products (
  company_id, code, name, description, category, part_no, revision,
  material_grade, dimensions, unit, weight_per_piece, min_stock,
  location, ownership, owner_party, active, remarks
)
select
  '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001'::uuid,
  'BIC-FP-' || lpad((b.max_no + t.rn)::text, 4, '0'),
  'SHRI ENGG',
  '',
  'AUTO PARTS',
  t.part_no,
  '',
  '',
  t.dimensions,
  'PCS',
  null,
  0,
  '',
  'Company',
  '',
  true,
  ''
from to_insert t
cross join base b;

commit;
