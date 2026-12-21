import { Button, Stack, Typography } from "@mui/material"
import { RouterLink } from "@/shared/ui/router-link"
import { FeaturedFilm, MovieRail, SearchPanel } from "@/widgets/movie-list/movie-components"
import { publicBackend } from "@/shared/api/backend-server"
import type { MoviePage } from "@/shared/api/backend"
import { Recommendations } from "@/widgets/recommendations/recommendations"

export async function Home() {
  const { featured, items } = await publicBackend<MoviePage>("/movies?sort=popularity")
  const popularMovies = items.filter(movie => movie.popularity !== undefined)

  return (
    <Stack spacing={{ xs: 3, md: 4 }} data-screen="home" sx={{ pb: { md: 1 } }}>
      <Stack component="section" spacing={{ xs: 1.5, md: 2 }} sx={{
        minHeight: { xs: 138, md: 196 }, pt: { md: 3 }, alignItems: { xs: "stretch", md: "center" },
      }}>
        <Typography variant="h1">Что посмотреть сегодня?</Typography>
        <SearchPanel />
        <Button color="secondary" component={RouterLink} href="/catalog"
          sx={{ alignSelf: { xs: "start", md: "center" }, minHeight: 36, px: 1 }}>
          Открыть каталог
        </Button>
      </Stack>
      {featured && <FeaturedFilm movie={featured} />}
      <Stack component="section" spacing={{ xs: 1.5, md: 3 }}>
        <Typography variant="h2">Популярные фильмы</Typography>
        <MovieRail movies={popularMovies.slice(0, 6)} endLink={{ href: "/catalog", label: "Весь каталог", actionLabel: "В каталог" }} />
      </Stack>
      <Recommendations movies={items} rail />
    </Stack>
  )
}
