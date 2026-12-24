-- Development genre and account fixtures from frontend/mocks/{genres,users}.json.
-- Apply after the schema migrations.
BEGIN;

SELECT pg_advisory_xact_lock(617016, 1);

CREATE TEMP TABLE seed_genres ON COMMIT DROP AS
SELECT genre.name, genre.position
FROM jsonb_array_elements_text($genres$["Фантастика","Драма","Комедия","Боевик","Триллер","Приключения","Детектив","Ужасы"]$genres$::jsonb)
    WITH ORDINALITY AS genre(name, position);

CREATE TEMP TABLE seed_users ON COMMIT DROP AS
SELECT md5('cinematch:fixture:user:' || fixture.id)::uuid AS user_id, fixture.*
FROM jsonb_to_recordset($users$
[
  {"id":"demo-viewer","name":"cineviewer","email":"viewer@example.com","genres":[]},
  {"id":"demo-rating-1","name":"rating-demo-1","email":"rating-demo-1@example.com","genres":[]},
  {"id":"demo-rating-2","name":"rating-demo-2","email":"rating-demo-2@example.com","genres":[]}
]
$users$::jsonb) AS fixture(
    id text, name text, email text, genres jsonb
);

INSERT INTO public.genres (name, position)
SELECT seed.name,
    coalesce((SELECT max(position) FROM public.genres), 0)
        + row_number() OVER (ORDER BY seed.position)
FROM seed_genres AS seed
WHERE NOT EXISTS (
    SELECT FROM public.genres AS genre WHERE lower(genre.name) = lower(seed.name)
)
ON CONFLICT DO NOTHING;

-- This marker identifies fixture accounts without a usable password hash.
INSERT INTO public.users (id, name, email, password_hash)
SELECT user_id, name, email, '!cinematch-seed-no-login'
FROM seed_users
ON CONFLICT DO NOTHING;

-- A real account with a matching email must not receive fixture data.
CREATE TEMP TABLE seed_accounts ON COMMIT DROP AS
SELECT seed.*
FROM seed_users AS seed
JOIN public.users AS account ON account.id = seed.user_id AND account.email = seed.email
WHERE account.password_hash = '!cinematch-seed-no-login';

INSERT INTO public.user_genres (user_id, genre_id)
SELECT account.user_id, genre.id
FROM seed_accounts AS account
CROSS JOIN LATERAL jsonb_array_elements_text(account.genres) AS preference(name)
JOIN public.genres AS genre ON lower(genre.name) = lower(preference.name)
ON CONFLICT (user_id, genre_id) DO NOTHING;

COMMIT;
