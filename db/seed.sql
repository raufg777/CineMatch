-- Development fixtures from frontend/mocks/{films,genres,users}.json.
-- Apply after the schema migrations. Provider homepages in the mocks are omitted.
BEGIN;

SELECT pg_advisory_xact_lock(617016, 1);

CREATE TEMP TABLE seed_films ON COMMIT DROP AS
SELECT *
FROM jsonb_to_recordset($films$
[
  {"id":"the-dark-knight","title":"Тёмный рыцарь","year":2008,"externalRating":9,"popularity":98,"description":"Бэтмен и его союзники пытаются защитить Готэм от Джокера.","poster":"/films/the-dark-knight.webp","country":"Великобритания","genres":["Боевик","Триллер"]},
  {"id":"inception","title":"Начало","year":2010,"externalRating":8.8,"popularity":99,"description":"Команда специалистов пытается внедрить идею в сознание человека через его сны.","poster":"/films/inception.webp","country":"США","genres":["Фантастика","Триллер"]},
  {"id":"interstellar","title":"Интерстеллар","year":2014,"externalRating":8.7,"popularity":100,"description":"Земля становится непригодной для жизни. Бывший пилот Купер отправляется с командой исследователей через червоточину в поисках нового дома для человечества.","poster":"/films/interstellar.webp","country":"США","genres":["Фантастика","Драма","Приключения"]},
  {"id":"dune-part-two","title":"Дюна: Часть вторая","year":2024,"externalRating":8.5,"popularity":91,"description":"Пол Атрейдес объединяется с фременами и выбирает своё будущее на Арракисе.","poster":"/films/dune-part-two.webp","country":"Канада","genres":["Фантастика"],"featuredYear":2024},
  {"id":"whiplash","title":"Одержимость","year":2014,"externalRating":8.5,"popularity":95,"description":"Молодой барабанщик учится в консерватории у требовательного преподавателя.","poster":"/films/whiplash.webp","genres":["Драма"]},
  {"id":"oppenheimer","title":"Оппенгеймер","year":2023,"externalRating":8.3,"popularity":97,"description":"История физика Роберта Оппенгеймера и его работы над Манхэттенским проектом.","poster":"/films/oppenheimer.webp","country":"США","genres":["Драма"]},
  {"id":"mad-max-fury-road","title":"Безумный Макс: Дорога ярости","year":2015,"externalRating":8.1,"popularity":96,"description":"Макс и Фуриоса пытаются уйти от преследователей в пустыне.","poster":"/films/mad-max-fury-road.webp","country":"Австралия","genres":["Боевик"]},
  {"id":"dune","title":"Дюна","year":2021,"externalRating":8,"popularity":94,"description":"Пол Атрейдес отправляется на пустынную планету Арракис.","poster":"/films/dune.webp","country":"Канада","genres":["Фантастика"]},
  {"id":"blade-runner-2049","title":"Бегущий по лезвию 2049","year":2017,"externalRating":8,"popularity":90,"description":"Офицер Кей расследует находку, которая может изменить его представление о мире.","poster":"/films/blade-runner-2049.webp","country":"Канада","genres":["Фантастика"]},
  {"id":"arrival","title":"Прибытие","year":2016,"externalRating":7.9,"popularity":93,"description":"Лингвист Луиза Бэнкс пытается установить контакт с прибывшими на Землю пришельцами.","poster":"/films/arrival.webp","country":"Канада","genres":["Фантастика","Драма"]},
  {"id":"gravity","title":"Гравитация","year":2013,"externalRating":7.7,"popularity":92,"description":"После аварии на орбите астронавты ищут способ вернуться на Землю.","poster":"/films/gravity.webp","country":"Великобритания","genres":["Фантастика","Триллер"]},
  {"id":"tenet","title":"Довод","year":2020,"externalRating":7.3,"popularity":89,"description":"Агент пытается предотвратить катастрофу с помощью технологии, обращающей ход времени.","poster":"/films/tenet.webp","country":"Великобритания","genres":["Триллер"]}
]
$films$::jsonb) AS fixture(
    id text, title text, year smallint, "externalRating" numeric, popularity numeric,
    description text, poster text, country text, "featuredYear" smallint, genres jsonb
);

CREATE TEMP TABLE seed_genres ON COMMIT DROP AS
SELECT genre.name, genre.position
FROM jsonb_array_elements_text($genres$["Фантастика","Драма","Комедия","Боевик","Триллер","Приключения","Детектив","Ужасы"]$genres$::jsonb)
    WITH ORDINALITY AS genre(name, position);

CREATE TEMP TABLE seed_users ON COMMIT DROP AS
SELECT md5('cinematch:fixture:user:' || fixture.id)::uuid AS user_id, fixture.*
FROM jsonb_to_recordset($users$
[
  {"id":"demo-viewer","name":"cineviewer","email":"viewer@example.com","genres":[],"favorites":["inception"],"watchLater":[],"ratings":{"interstellar":8}},
  {"id":"demo-rating-1","name":"rating-demo-1","email":"rating-demo-1@example.com","genres":[],"favorites":[],"watchLater":[],"ratings":{"interstellar":9}},
  {"id":"demo-rating-2","name":"rating-demo-2","email":"rating-demo-2@example.com","genres":[],"favorites":[],"watchLater":[],"ratings":{"interstellar":9}}
]
$users$::jsonb) AS fixture(
    id text, name text, email text, genres jsonb, favorites jsonb, "watchLater" jsonb, ratings jsonb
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

INSERT INTO public.movies (
    slug, title, release_year, description, poster, country_code, featured_year, external_rating, popularity
)
SELECT seed.id, seed.title, seed.year, seed.description, seed.poster,
    CASE seed.country
        WHEN 'Великобритания' THEN 'GB'
        WHEN 'США' THEN 'US'
        WHEN 'Канада' THEN 'CA'
        WHEN 'Австралия' THEN 'AU'
    END,
    CASE WHEN NOT EXISTS (SELECT FROM public.movies WHERE featured_year IS NOT NULL)
        THEN seed."featuredYear"
    END,
    seed."externalRating", seed.popularity
FROM seed_films AS seed
WHERE NOT EXISTS (SELECT FROM public.movies AS movie WHERE movie.slug = seed.id)
ORDER BY seed.id
ON CONFLICT DO NOTHING;

WITH missing_genres AS (
    SELECT movie.id AS movie_id, genre.id AS genre_id, seed_genre.position
    FROM seed_films AS seed
    CROSS JOIN LATERAL jsonb_array_elements_text(seed.genres)
        WITH ORDINALITY AS seed_genre(name, position)
    JOIN public.movies AS movie ON movie.slug = seed.id
    JOIN public.genres AS genre ON lower(genre.name) = lower(seed_genre.name)
    WHERE NOT EXISTS (
        SELECT FROM public.movie_genres AS existing
        WHERE existing.movie_id = movie.id AND existing.genre_id = genre.id
    )
)
INSERT INTO public.movie_genres (movie_id, genre_id, position)
SELECT missing.movie_id, missing.genre_id,
    coalesce((
        SELECT max(existing.position)
        FROM public.movie_genres AS existing
        WHERE existing.movie_id = missing.movie_id
    ), 0) + row_number() OVER (PARTITION BY missing.movie_id ORDER BY missing.position)
FROM missing_genres AS missing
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

INSERT INTO public.favorites (user_id, movie_id)
SELECT account.user_id, movie.id
FROM seed_accounts AS account
CROSS JOIN LATERAL jsonb_array_elements_text(account.favorites) AS favorite(slug)
JOIN public.movies AS movie ON movie.slug = favorite.slug
ON CONFLICT (user_id, movie_id) DO NOTHING;

INSERT INTO public.watch_later (user_id, movie_id)
SELECT account.user_id, movie.id
FROM seed_accounts AS account
CROSS JOIN LATERAL jsonb_array_elements_text(account."watchLater") AS saved(slug)
JOIN public.movies AS movie ON movie.slug = saved.slug
ON CONFLICT (user_id, movie_id) DO NOTHING;

INSERT INTO public.ratings (user_id, movie_id, value)
SELECT account.user_id, movie.id, rating.value::smallint
FROM seed_accounts AS account
CROSS JOIN LATERAL jsonb_each_text(account.ratings) AS rating(slug, value)
JOIN public.movies AS movie ON movie.slug = rating.slug
ON CONFLICT (user_id, movie_id) DO NOTHING;

COMMIT;
