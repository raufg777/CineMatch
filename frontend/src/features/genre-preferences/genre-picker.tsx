"use client"

import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined"
import BoltOutlined from "@mui/icons-material/BoltOutlined"
import CheckBoxOutlineBlankRounded from "@mui/icons-material/CheckBoxOutlineBlankRounded"
import CheckBoxRounded from "@mui/icons-material/CheckBoxRounded"
import ExploreOutlined from "@mui/icons-material/ExploreOutlined"
import LocalFireDepartmentOutlined from "@mui/icons-material/LocalFireDepartmentOutlined"
import ModeNightOutlined from "@mui/icons-material/ModeNightOutlined"
import SearchOutlined from "@mui/icons-material/SearchOutlined"
import SentimentSatisfiedAltOutlined from "@mui/icons-material/SentimentSatisfiedAltOutlined"
import TheatersOutlined from "@mui/icons-material/TheatersOutlined"
import { Box, Checkbox, FormControlLabel, FormGroup, Typography } from "@mui/material"

const icons: ReadonlyMap<string, typeof TheatersOutlined> = new Map([
  ["Фантастика", AutoAwesomeOutlined],
  ["Драма", TheatersOutlined],
  ["Комедия", SentimentSatisfiedAltOutlined],
  ["Боевик", LocalFireDepartmentOutlined],
  ["Триллер", BoltOutlined],
  ["Приключения", ExploreOutlined],
  ["Детектив", SearchOutlined],
  ["Ужасы", ModeNightOutlined],
])

export function GenrePicker({ genres, selected, onChange }: { genres: string[]; selected: string[]; onChange: (genres: string[]) => void }) {
  return (
    <FormGroup sx={{ width: "100%", display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, gap: 1.5 }}>
      {genres.map(genre => {
        const Icon = icons.get(genre) ?? TheatersOutlined
        const checked = selected.includes(genre)
        return (
          <FormControlLabel key={genre} labelPlacement="start" label={
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <Box sx={{
                width: 36, height: 36, display: "grid", placeItems: "center", borderRadius: 1, flexShrink: 0,
                bgcolor: checked ? "#443863" : "#302747", color: "secondary.main",
              }}><Icon fontSize="small" /></Box>
              <Typography fontWeight={500}>{genre}</Typography>
            </Box>
          } control={
            <Checkbox color="secondary" checked={checked} onChange={(_, on) => {
              onChange(on ? [...selected, genre] : selected.filter(item => item !== genre))
            }}
              icon={<CheckBoxOutlineBlankRounded />}
              checkedIcon={<CheckBoxRounded />}
              sx={{ p: 0.75, color: "text.secondary" }} />
          } sx={{
            m: 0, px: 1.5, minHeight: 64, justifyContent: "space-between", borderRadius: 1,
            bgcolor: checked ? "#302747" : "background.default", border: 1, borderColor: checked ? "secondary.main" : "divider",
            "&:hover": { bgcolor: "#302747" },
          }} />
        )
      })}
    </FormGroup>
  )
}
