CREATE TABLE public.movies (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    title text NOT NULL,
    release_year smallint NOT NULL,
    release_date date,
    description text NOT NULL,
    poster text NOT NULL,
    country_code text,
    featured_year smallint,
    external_rating numeric,
    popularity numeric,
    CONSTRAINT movies_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT movies_title_nonblank CHECK (title ~ '[^[:space:]]'),
    CONSTRAINT movies_description_nonblank CHECK (description ~ '[^[:space:]]'),
    CONSTRAINT movies_poster_nonblank CHECK (poster ~ '[^[:space:]]'),
    CONSTRAINT movies_release_year_range CHECK (release_year BETWEEN 1 AND 9999),
    CONSTRAINT movies_release_date_year CHECK (EXTRACT(YEAR FROM release_date) = release_year),
    CONSTRAINT movies_country_code_format CHECK (country_code ~ '^[A-Z]{2}$'),
    CONSTRAINT movies_featured_year_range CHECK (featured_year BETWEEN 1 AND 9999),
    CONSTRAINT movies_external_rating_range CHECK (external_rating BETWEEN 0 AND 10),
    CONSTRAINT movies_popularity_range CHECK (popularity >= 0 AND popularity < 'Infinity'::numeric)
);

CREATE TABLE public.genres (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    position integer NOT NULL UNIQUE,
    CONSTRAINT genres_name_trimmed CHECK (name ~ '^[^[:space:]](.*[^[:space:]])?$'),
    CONSTRAINT genres_position_positive CHECK (position >= 1)
);

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_name_nonblank CHECK (name ~ '[^[:space:]]'),
    CONSTRAINT users_email_normalized CHECK (
        email = lower(email) AND email ~ '^[^[:space:]](.*[^[:space:]])?$'
    ),
    CONSTRAINT users_password_hash_nonblank CHECK (password_hash ~ '[^[:space:]]')
);

CREATE TABLE public.movie_genres (
    movie_id bigint REFERENCES public.movies (id) ON DELETE CASCADE,
    genre_id integer REFERENCES public.genres (id) ON DELETE RESTRICT,
    position integer NOT NULL,
    PRIMARY KEY (movie_id, genre_id),
    UNIQUE (movie_id, position),
    CONSTRAINT movie_genres_position_positive CHECK (position >= 1)
);

CREATE TABLE public.ratings (
    user_id uuid REFERENCES public.users (id) ON DELETE CASCADE,
    movie_id bigint REFERENCES public.movies (id) ON DELETE CASCADE,
    value smallint NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, movie_id),
    CONSTRAINT ratings_value_range CHECK (value BETWEEN 1 AND 10)
);

CREATE TABLE public.favorites (
    user_id uuid REFERENCES public.users (id) ON DELETE CASCADE,
    movie_id bigint REFERENCES public.movies (id) ON DELETE CASCADE,
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, movie_id)
);

CREATE TABLE public.watch_later (
    user_id uuid REFERENCES public.users (id) ON DELETE CASCADE,
    movie_id bigint REFERENCES public.movies (id) ON DELETE CASCADE,
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, movie_id)
);

CREATE TABLE public.user_genres (
    user_id uuid REFERENCES public.users (id) ON DELETE CASCADE,
    genre_id integer REFERENCES public.genres (id) ON DELETE RESTRICT,
    PRIMARY KEY (user_id, genre_id)
);

CREATE TABLE public.watch_links (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    movie_id bigint NOT NULL REFERENCES public.movies (id) ON DELETE CASCADE,
    provider_name text NOT NULL,
    url text NOT NULL,
    region_code text NOT NULL,
    source text NOT NULL,
    verified_at timestamptz NOT NULL,
    UNIQUE (movie_id, region_code, url),
    CONSTRAINT watch_links_provider_name_nonblank CHECK (provider_name ~ '[^[:space:]]'),
    CONSTRAINT watch_links_url_https CHECK (url LIKE 'https://%'),
    CONSTRAINT watch_links_region_code_format CHECK (region_code ~ '^[A-Z]{2}$'),
    CONSTRAINT watch_links_source_nonblank CHECK (source ~ '[^[:space:]]')
);

CREATE UNIQUE INDEX movies_single_featured_idx ON public.movies ((1))
    WHERE featured_year IS NOT NULL;
CREATE UNIQUE INDEX genres_name_lower_idx ON public.genres (lower(name));

CREATE INDEX movies_release_year_idx ON public.movies (release_year);
CREATE INDEX movies_country_code_idx ON public.movies (country_code);
CREATE INDEX movies_external_rating_idx ON public.movies (external_rating DESC NULLS LAST);
CREATE INDEX movies_popularity_idx ON public.movies (popularity DESC NULLS LAST);

CREATE INDEX movie_genres_genre_id_idx ON public.movie_genres (genre_id);
CREATE INDEX ratings_movie_id_idx ON public.ratings (movie_id);
CREATE INDEX favorites_movie_id_idx ON public.favorites (movie_id);
CREATE INDEX watch_later_movie_id_idx ON public.watch_later (movie_id);
CREATE INDEX user_genres_genre_id_idx ON public.user_genres (genre_id);
