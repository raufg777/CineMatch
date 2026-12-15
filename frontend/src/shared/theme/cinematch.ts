"use client"

import { createTheme } from "@mui/material/styles"

const focus = { outline: "2px solid #B9A6FF", outlineOffset: 2 }

export const theme = createTheme({
  spacing: 8,
  shape: { borderRadius: 12 },
  palette: {
    mode: "dark",
    primary: { main: "#FFC46A", contrastText: "#221703" },
    secondary: { main: "#B9A6FF", contrastText: "#21163B" },
    background: { default: "#111318", paper: "#1D212B" },
    text: { primary: "#F3F4F7", secondary: "#C0C5D0", disabled: "#8992A3" },
    action: { disabled: "#8992A3", disabledBackground: "#272C36", hover: "#272C36" },
    divider: "#626A7C",
    error: { main: "#FF9B9B" },
    success: { main: "#92D9AB" },
  },
  typography: {
    fontFamily: "Roboto, Arial, sans-serif",
    h1: { fontSize: "1.625rem", lineHeight: "34px", fontWeight: 700,
      "@media (min-width: 900px)": { fontSize: "2rem", lineHeight: "40px" } },
    h2: { fontSize: "1.625rem", lineHeight: "34px", fontWeight: 700 },
    body1: { fontSize: "1rem", lineHeight: "24px" },
    body2: { fontSize: "0.875rem", lineHeight: "20px" },
    button: { fontSize: "0.875rem", lineHeight: "24px", fontWeight: 500, letterSpacing: "0.4px", textTransform: "uppercase" },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { "a:focus-visible": focus } },
    MuiButtonBase: { styleOverrides: { root: { "&.Mui-focusVisible": focus } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: {
      root: { minHeight: 44, padding: "6px 16px", "@media (min-width: 900px)": { minHeight: 36 } },
      containedPrimary: {
        "@media (hover: hover)": { "&:hover": { backgroundColor: "#FFD48F" } },
        "&:active": { backgroundColor: "#EAA64B" },
      },
      outlinedSecondary: {
        "@media (hover: hover)": { "&:hover": { backgroundColor: "#302747" } },
        "&:active": { backgroundColor: "#3B3452" },
      },
    } },
    MuiLink: { styleOverrides: { root: { "&:hover": { color: "#FFD48F" }, "&:active": { color: "#EAA64B" } } } },
    MuiOutlinedInput: { styleOverrides: { root: {
      backgroundColor: "#1D212B",
      "& .MuiOutlinedInput-notchedOutline": { borderColor: "#626A7C" },
      "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#C0C5D0" },
      "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: "#B9A6FF" },
      "&.Mui-error .MuiOutlinedInput-notchedOutline": { borderColor: "#FF9B9B" },
    } } },
    MuiInputLabel: { styleOverrides: { root: { color: "#C0C5D0" } } },
    MuiChip: { styleOverrides: { root: { fontSize: "0.75rem", lineHeight: "18px", fontWeight: 500, borderRadius: 999 } } },
  },
})
