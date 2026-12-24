ALTER TABLE public.movies
    ALTER COLUMN description DROP NOT NULL,
    ALTER COLUMN poster DROP NOT NULL;

CREATE TABLE public.catalog_movie_sources (
    source_url text PRIMARY KEY,
    movie_id bigint NOT NULL REFERENCES public.movies (id) ON DELETE CASCADE,
    CONSTRAINT catalog_movie_sources_https CHECK (source_url LIKE 'https://%')
);

CREATE INDEX catalog_movie_sources_movie_id_idx ON public.catalog_movie_sources (movie_id);
