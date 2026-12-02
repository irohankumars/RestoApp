import { CircleAlert, Eye, EyeOff } from 'lucide-react-native';
import { useState, type PropsWithChildren } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { errorPresentation, safeFieldError } from '../lib/errors';

import { fonts, radius, spacing, useTheme } from '../theme/theme';

type TextKind = 'title' | 'heading' | 'body' | 'label' | 'muted' | 'error' | 'attention';
export function Copy({ children, kind = 'body' }: PropsWithChildren<{ kind?: TextKind }>) {
  const { colors } = useTheme();
  const color = kind === 'error' ? colors.danger
    : kind === 'attention' ? colors.attention
      : kind === 'muted' ? colors.muted : colors.text;
  return <Text accessibilityRole={kind === 'heading' || kind === 'title' ? 'header' : undefined}
    accessibilityLiveRegion={kind === 'error' || kind === 'attention' ? 'polite' : undefined}
    style={[styles[kind], { color }]}>{children}</Text>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  const { colors } = useTheme();
  const { heading, description, retryable } = errorPresentation(message);
  return <View style={{ gap: 8 }}>
    <CircleAlert size={24} color={colors.danger} />
    <Copy kind="heading">{heading}</Copy>
    <Copy kind="error">{description}</Copy>
    {retry && (retryable || message === 'Something went wrong. Please try again.')
      && <Button title="Try Again" onPress={retry} />}
  </View>;
}

export function Screen({ children, tabbed, header, scrollEnabled }: PropsWithChildren<{ tabbed?: boolean; header?: boolean; scrollEnabled?: boolean }>) {
  const { colors } = useTheme();
  return <SafeAreaView edges={tabbed ? ['left', 'right'] : header ? ['left', 'right', 'bottom'] : ['top', 'left', 'right', 'bottom']}
    style={[styles.fill, { backgroundColor: colors.background }]}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
      <ScrollView scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        contentContainerStyle={styles.scroll}>
        <View style={styles.content}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Heading({ title, description }: { title: string; description?: string }) {
  return <View style={styles.compact}>
    <Copy kind="title">{title}</Copy>
    {description && <Copy kind="muted">{description}</Copy>}
  </View>;
}

export function Panel({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  return <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    {children}
  </View>;
}

export function Button({ title, onPress, loading = false, disabled = false, variant = 'primary', accessibilityLabel }: {
  title: string; onPress: () => void; loading?: boolean; disabled?: boolean; accessibilityLabel?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
}) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  const quiet = variant === 'quiet';
  const color = primary ? colors.onAccent : variant === 'danger' ? colors.danger : quiet ? colors.accent : colors.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title}
    accessibilityState={{ disabled: disabled || loading, busy: loading }}
    disabled={loading || disabled} onPress={onPress}
    android_ripple={quiet ? undefined : { color: colors.border }}
    style={({ pressed }) => [styles.button, {
      backgroundColor: primary ? colors.accent : quiet ? 'transparent' : colors.surface,
      borderColor: primary ? colors.accent : quiet ? 'transparent' : colors.border,
      opacity: disabled ? 0.5 : pressed ? 0.82 : 1,
    }]}>
    {loading ? <ActivityIndicator color={color} /> : <Text style={[styles.label, { color }]}>{title}</Text>}
  </Pressable>;
}

export function Field<T extends FieldValues>({ control, name, label, secureTextEntry, editable, ...props }: TextInputProps & {
  control: Control<T>; name: FieldPath<T>; label: string;
}) {
  const { colors, mode } = useTheme();
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;

  return <Controller control={control} name={name}
    render={({ field: { onChange, onBlur, value, ref }, fieldState: { error } }) =>
      <View style={styles.compact}>
        <Copy kind="label">{label}</Copy>
        <View style={[styles.field, { backgroundColor: colors.surface,
          borderColor: error ? colors.danger : focused ? colors.accent : colors.border }]}>
          <TextInput keyboardAppearance={mode} {...props} ref={ref} accessibilityLabel={label} value={value} editable={editable}
            secureTextEntry={secureTextEntry && !visible} autoCapitalize={secureTextEntry ? 'none' : props.autoCapitalize}
            onFocus={() => setFocused(true)}
            onBlur={() => { setFocused(false); onBlur(); }} onChangeText={onChange}
            placeholderTextColor={colors.muted} selectionColor={colors.accent}
            style={[styles.input, props.multiline && styles.multiline, { color: colors.text }]} />
          {secureTextEntry && <Pressable style={styles.iconButton} accessibilityRole="button"
            accessibilityLabel={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
            onPress={() => setVisible(!visible)}>
            <VisibilityIcon size={19} color={colors.muted} />
          </Pressable>}
        </View>
        {error?.message && <Copy kind="error">{safeFieldError(error.message)}</Copy>}
      </View>
    } />;
}

export function LoadingScreen() {
  const { colors } = useTheme();
  return <View style={[styles.fill, styles.center, { backgroundColor: colors.background }]}>
    <ActivityIndicator accessibilityLabel="Loading RestoApp" color={colors.accent} size="large" />
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { justifyContent: 'center', alignItems: 'center' },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, alignItems: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 490, gap: spacing.md },
  compact: { gap: spacing.xs },
  title: { fontFamily: fonts.heading, fontSize: 31, lineHeight: 36, letterSpacing: -0.55 },
  heading: { fontFamily: fonts.heading, fontSize: 21, lineHeight: 26, letterSpacing: -0.25 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.label, fontSize: 15, lineHeight: 21 },
  muted: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  error: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  attention: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  panel: { borderWidth: 1, borderRadius: radius, padding: spacing.md, gap: spacing.sm },
  button: { minHeight: 50, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  field: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: 1 },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 16, minHeight: 52, paddingHorizontal: spacing.md },
  multiline: { minHeight: 80, textAlignVertical: 'top', paddingVertical: spacing.sm },
  iconButton: { width: 48, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center' },
});



