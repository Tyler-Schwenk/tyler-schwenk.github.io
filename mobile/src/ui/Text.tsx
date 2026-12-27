import { StyleSheet, Text as NativeText, type TextProps } from "react-native";
import { FONT, usePalette, type Palette } from "~/theme/theme";

type Tone = Exclude<keyof Palette, "bg" | "raised" | "line">;

const styles = StyleSheet.create({
  body: { fontFamily: FONT.mono, fontSize: 20, lineHeight: 24 },
  small: { fontFamily: FONT.mono, fontSize: 17, lineHeight: 21 },
  label: { fontFamily: FONT.wide, fontSize: 11, lineHeight: 16, letterSpacing: 0.4, textTransform: "uppercase" },
  heading: { fontFamily: FONT.wide, fontSize: 15, lineHeight: 24 },
  title: { fontFamily: FONT.wide, fontSize: 22, lineHeight: 30, textTransform: "uppercase" },
});

// the wide font's already huge, so it stops growing before it breaks its boxes. body text keeps going
const WIDE_MAX_SCALE = 1.5;
const BODY_MAX_SCALE = 2.2;

export type TextVariant = keyof typeof styles;

export type Props = TextProps & { variant?: TextVariant; tone?: Tone };

/** the app's text: small and body are the terminal font, label, heading and title the wide one. */
export function Text({ variant = "body", tone = "ink", style, ...rest }: Props) {
  const palette = usePalette();
  const isWide = variant !== "body" && variant !== "small";
  return (
    <NativeText
      maxFontSizeMultiplier={isWide ? WIDE_MAX_SCALE : BODY_MAX_SCALE}
      accessibilityRole={variant === "title" || variant === "heading" ? "header" : undefined}
      {...rest}
      style={[styles[variant], { color: palette[tone] }, style]}
    />
  );
}
