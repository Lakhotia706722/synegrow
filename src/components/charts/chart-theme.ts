export type ChartColorToken =
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5"
  | "primary"
  | "accent"
  | "success"
  | "warning"
  | "destructive"
  | "muted-foreground";

export interface ChartTheme {
  text: string;
  mutedText: string;
  border: string;
  surface: string;
  fontFamily: string;
  palette: string[];
  color: (token: ChartColorToken) => string;
}

// Indigo first, then violet, so multi-series charts lead with the brand pair.
const PALETTE_TOKENS: ChartColorToken[] = ["chart-1", "chart-5", "chart-2", "chart-3", "chart-4"];

/** Reads the active theme's CSS variables so charts follow light/dark mode and brand tokens. */
export function readChartTheme(): ChartTheme {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const color = (token: ChartColorToken) => read(token);
  return {
    text: read("foreground"),
    mutedText: read("muted-foreground"),
    border: read("border"),
    surface: read("card"),
    // next/font registers hashed family names; canvas needs the resolved stack.
    fontFamily: getComputedStyle(document.body).fontFamily || "sans-serif",
    palette: PALETTE_TOKENS.map(color),
    color,
  };
}

export function paletteColor(theme: ChartTheme, index: number, token?: ChartColorToken): string {
  if (token) return theme.color(token);
  return theme.palette[index % theme.palette.length] ?? theme.text;
}

export function tooltipBase(theme: ChartTheme) {
  return {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    textStyle: { color: theme.text, fontSize: 12 },
    extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,0.18);",
  };
}

export function axisBase(theme: ChartTheme) {
  return {
    axisLine: { lineStyle: { color: theme.border } },
    axisTick: { show: false },
    axisLabel: { color: theme.mutedText, fontSize: 11 },
    splitLine: { lineStyle: { color: theme.border, type: "dashed" as const } },
  };
}

/** Same colour with a new alpha, for `#rrggbb` and `rgb()` values; anything else is returned as is. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(color);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  return color;
}

/** Vertical fade under a line, from the series colour to transparent. */
export function areaGradient(color: string) {
  return {
    type: "linear" as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: withAlpha(color, 0.32) },
      { offset: 1, color: withAlpha(color, 0) },
    ],
  };
}
