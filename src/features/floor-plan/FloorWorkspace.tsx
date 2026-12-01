import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Heading } from '../../components/ui';
import { spacing, useTheme } from '../../theme/theme';
import { FloorScreen } from '../management/FloorScreen';
import { EditorCanvas } from './EditorCanvas';

function FloorShell({ edit, leave }: { edit?: () => void; leave?: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  return <SafeAreaView edges={leave ? ['top', 'bottom', 'left', 'right'] : ['top', 'left', 'right']}
    style={[styles.screen, { backgroundColor: colors.background }]}>
    <View style={[styles.header, leave && styles.editorHeader]}>
      {leave && <View style={styles.back}><Button title="‹" accessibilityLabel="Back" variant="quiet" onPress={leave} /></View>}
      <Heading title={leave ? 'Edit Layout' : 'Floor Plan'} />
      {edit && <Button title="Edit Layout" variant="quiet" onPress={edit} />}
    </View>
    {leave ? <EditorCanvas onPublished={leave} /> : <EditorCanvas readOnly onTable={(table) =>
      router.push({ pathname: '/floor-table-details', params: { table } })} />}
  </SafeAreaView>;
}

export function OwnerFloorScreen() {
  const { add, edit } = useLocalSearchParams<{ add?: string; edit?: string }>();
  const router = useRouter();

  // Keep existing catalog shortcuts independent of the layout editor.
  if (add || edit) return <FloorScreen onExit={() => router.setParams({ add: '', edit: '' })} />;
  return <FloorShell edit={() => router.push('/floor-editor')} />;
}

export function OwnerDesign() {
  const router = useRouter();
  return <FloorShell leave={() => router.canGoBack() ? router.back() : router.replace('/floor-plan')} />;
}

export function ServerFloorScreen() {
  return <FloorShell />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.md },
  editorHeader: { justifyContent: 'center', minHeight: 48 },
  back: { position: 'absolute', left: spacing.md, zIndex: 1 },
});
