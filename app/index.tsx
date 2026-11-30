import { Redirect } from 'expo-router';

import { Button, Copy, Heading, LoadingScreen, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { workspaceDestination } from '../src/lib/workspace';
import { useAction } from '../src/features/forms';
import { authStage } from '../src/lib/auth-trace';

export default function Index() {
  const { session, workspace, reloadWorkspace, signOut } = useAuth();
  const action = useAction();
  if (!session) return <Redirect href="/welcome" />;
  const destination = workspace?.data ? workspaceDestination(workspace.data) : null;
  if (destination) {
    authStage('route guard destination', destination);
    return <Redirect href={destination} />;
  }
  if (!workspace?.error && !workspace?.data) return <LoadingScreen />;

  return <Screen>
    <Heading title="Workspace unavailable"
      description={workspace.error ?? 'Your restaurant membership is inactive. Contact your restaurant owner for access.'} />
    {action.error && <Copy kind="error">{action.error}</Copy>}
    <Button title="Retry" onPress={reloadWorkspace} disabled={action.busy} />
    <Button title="Log out" variant="danger" loading={action.busy} onPress={() => void action.run(signOut)} />
  </Screen>;
}


