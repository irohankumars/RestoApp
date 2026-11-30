import { ImagePlus } from 'lucide-react-native';
import { useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import {
  Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch,
  Text, TextInput, View, type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Copy, Heading, LoadingScreen } from '../../components/ui';
import { imageUri, pickImage, type ImageDraft } from '../../lib/image-draft';
import { fonts, spacing, useTheme } from '../../theme/theme';
import { useAction } from '../forms';

export type Choice = { value: string; label: string };

export function Chips({ label, choices, value, onChange }: {
  label: string; choices: readonly Choice[]; value: string; onChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  return <View style={styles.group}>
    <Copy kind="label">{label}</Copy>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
      {choices.map((choice) => {
        const selected = choice.value === value;
        return <Pressable key={choice.value} accessibilityRole="button" accessibilityState={{ selected }}
          onPress={() => onChange(choice.value)} style={[styles.chip, {
            backgroundColor: selected ? colors.background : colors.surface, borderColor: selected ? colors.accent : colors.border,
          }]}>
          <Text style={[styles.chipText, { color: selected ? colors.accent : colors.text }]}>{choice.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

export function Input({ label, ...props }: TextInputProps & { label: string }) {
  const { colors, mode } = useTheme();
  return <View style={styles.group}>
    <Copy kind="label">{label}</Copy>
    <TextInput keyboardAppearance={mode} {...props} accessibilityLabel={label} placeholderTextColor={colors.muted} selectionColor={colors.accent}
      style={[styles.input, props.multiline && styles.multiline, {
        backgroundColor: colors.surface, borderColor: colors.border, color: colors.text,
      }]} />
  </View>;
}

export function Toggle({ label, value, onChange, disabled }: {
  label: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean;
}) {
  const { colors } = useTheme();
  return <View style={styles.between}>
    <View style={styles.grow}><Copy kind="label">{label}</Copy></View>
    <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled}
      trackColor={{ true: colors.accent, false: colors.border }} />
  </View>;
}

export function useSheetTransition() {
  const [visible, setVisible] = useState(true);
  const next = useRef<(() => void) | null>(null);

  function afterDismiss(callback: () => void) {
    if (Platform.OS !== 'ios') {
      callback();
      return;
    }
    next.current = callback;
    setVisible(false);
  }

  function onDismiss() {
    const callback = next.current;
    next.current = null;
    callback?.();
  }

  return { visible, afterDismiss, onDismiss };
}

export function Sheet({ title, close, busy, visible = true, onDismiss, footer, bottom = false, children }: PropsWithChildren<{
  title: string; close: () => void; busy?: boolean; visible?: boolean; onDismiss?: () => void; footer?: ReactNode; bottom?: boolean;
}>) {
  const { colors } = useTheme();
  return <Modal visible={visible} onDismiss={onDismiss} animationType="slide" transparent={bottom} presentationStyle={bottom ? 'overFullScreen' : Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
    onRequestClose={() => { if (!busy) close(); }}>
    <View style={bottom ? { flex: 1, justifyContent: 'flex-end' } : styles.fill}>
      {bottom && <Pressable style={styles.fill} accessibilityLabel="Dismiss sheet" onPress={busy ? undefined : close} />}
    <SafeAreaView style={[bottom ? { height: '65%', borderTopWidth: 1, borderColor: colors.border } : styles.fill, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheet}>
          <View style={styles.between}>
            <View style={styles.grow}><Heading title={title} /></View>
            <Button title="Cancel" variant="quiet" disabled={busy} onPress={close} />
          </View>
          {children}
        </ScrollView>
        {footer && <View style={[styles.footer, { backgroundColor: colors.background, borderColor: colors.border }]}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
    </View>
  </Modal>;
}

export function Editor({ title, close, children, save, submitLabel = 'Save changes', sticky = false }: PropsWithChildren<{
  title: string; close: () => void; save: () => Promise<void>; submitLabel?: string; sticky?: boolean;
}>) {
  const action = useAction();
  const submit = <>
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title={submitLabel} loading={action.busy} onPress={() => void action.run(save)} />
  </>;
  return <Sheet title={title} close={close} busy={action.busy} footer={sticky ? submit : undefined}>
    {children}
    {!sticky && submit}
  </Sheet>;
}

export function LoadState({ error, retry }: { error: string; retry: () => void }) {
  if (!error) return <LoadingScreen />;
  return <View style={styles.sheet}>
    <Copy kind="error">{error}</Copy>
    <Button title="Try again" onPress={retry} />
  </View>;
}

export function confirmAction(title: string, message: string, label: string, run: () => void) {
  Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: label, style: 'destructive', onPress: run }], { cancelable: true });
}

function LocalPhoto({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);
  const { colors } = useTheme();
  return failed ? <ImagePlus size={23} color={colors.accent} />
    : <Image source={{ uri }} style={styles.photo} resizeMode="cover" onError={() => setFailed(true)} />;
}

export function Thumbnail({ name, uri }: { name: string | null; uri?: string }) {
  const { colors } = useTheme();
  const source = uri ?? imageUri(name);
  return <View style={[styles.thumbnail, { backgroundColor: colors.surface }]}>
    {source ? <LocalPhoto key={source} uri={source} />
      : <ImagePlus size={23} color={colors.accent} />}
  </View>;
}

export function PhotoInput({ label, value, onChange, uri }: {
  label: string; value: ImageDraft; onChange: (value: ImageDraft) => void; uri?: string;
}) {
  const action = useAction();
  return <View style={styles.group}>
    <Copy kind="label">{label}</Copy>
    <View style={styles.between}>
      <Thumbnail name={value.name} uri={value.pending?.uri ?? uri} />
      <View style={styles.grow}>
        <Button title={value.name || value.pending ? 'Replace image' : 'Choose image'} variant="secondary" loading={action.busy}
          onPress={() => void action.run(async () => onChange(await pickImage(value)))} />
      </View>
    </View>
    {!!(value.name || value.pending) && <Button title="Remove image" variant="quiet" disabled={action.busy} onPress={() => onChange({ name: null })} />}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
  </View>;
}

export function Reorder({ up, down, disabled }: { up?: () => void; down?: () => void; disabled?: boolean }) {
  return <View style={styles.chips}>
    <Button title="Move up" variant="quiet" disabled={disabled || !up} onPress={() => up?.()} />
    <Button title="Move down" variant="quiet" disabled={disabled || !down} onPress={() => down?.()} />
  </View>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1 },
  group: { gap: spacing.xs },
  chips: { flexDirection: 'row', gap: spacing.xs },
  chip: { minHeight: 48, borderWidth: 1, borderRadius: 22, justifyContent: 'center', paddingHorizontal: spacing.sm },
  chipText: { fontFamily: fonts.label, fontSize: 14 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: spacing.md, fontFamily: fonts.body, fontSize: 16 },
  multiline: { minHeight: 84, paddingVertical: spacing.sm, textAlignVertical: 'top' },
  between: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, justifyContent: 'space-between' },
  sheet: { width: '100%', maxWidth: 540, alignSelf: 'center', padding: spacing.lg, gap: spacing.md },
  footer: { width: '100%', maxWidth: 540, alignSelf: 'center', padding: spacing.md, gap: spacing.xs, borderTopWidth: 1 },
  thumbnail: { width: 54, height: 54, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
});




