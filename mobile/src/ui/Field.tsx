import { useState, type ComponentProps } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { FONT, GAP, TOUCH_TARGET, usePalette } from "~/theme/theme";
import { TextButton } from "./Button";
import { Text } from "./Text";

type FieldProps = ComponentProps<typeof TextInput> & {
  label: string;
  /** what's wrong with what's in it. */
  problem?: string | null;
  hint?: string;
};

/** a labelled box to type in. with a maxLength, a long one counts down as it fills. */
export function Field({ label, problem, hint, style, multiline, onFocus, onBlur, ref, ...input }: FieldProps) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  const borderColor = problem ? palette.accent : focused ? palette.ink : palette.muted;
  const counts = multiline && input.maxLength !== undefined;
  return (
    <View style={styles.field}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={problem ?? hint}
        placeholderTextColor={palette.faint}
        selectionColor={palette.accent}
        keyboardAppearance="dark"
        maxFontSizeMultiplier={2}
        multiline={multiline}
        {...input}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, multiline && styles.multiline, { borderColor, color: palette.ink }, style]}
      />
      {problem ? (
        <Text variant="small" tone="accentSoft" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : (
        hint && (
          <Text variant="small" tone="muted">
            {hint}
          </Text>
        )
      )}
      {counts && (
        <Text variant="small" tone="faint" style={styles.count}>
          {input.value?.length ?? 0} of {input.maxLength}
        </Text>
      )}
    </View>
  );
}

/** a password box with a show button. isNew tells the phone to offer to make and save one. */
export function PasswordField({ isNew = false, ...field }: Omit<FieldProps, "secureTextEntry"> & { isNew?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <View>
      <Field
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNew ? "new-password" : "current-password"}
        textContentType={isNew ? "newPassword" : "password"}
        {...field}
        secureTextEntry={!shown}
      />
      <TextButton
        label={shown ? "hide" : "show"}
        accessibilityLabel={shown ? "Hide the password" : "Show the password"}
        onPress={() => setShown(!shown)}
        tone="muted"
        style={styles.show}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: GAP.xs + 2 },
  input: { minHeight: TOUCH_TARGET, borderWidth: 2, paddingHorizontal: 12, paddingVertical: 8, fontFamily: FONT.mono, fontSize: 22 },
  multiline: { minHeight: 120, textAlignVertical: "top" },
  count: { alignSelf: "flex-end" },
  show: { alignSelf: "flex-end" },
});
