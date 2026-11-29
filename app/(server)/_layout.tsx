import { Tabs } from 'expo-router';
import { Activity, ClipboardList, Table2, UserRound } from 'lucide-react-native';

import { tabFeedback, tabIcon, useTabOptions } from '../../src/components/mobileTabs';

export const unstable_settings = { initialRouteName: 'server' };

export default function ServerLayout() {
  const options = useTabOptions();
  return <Tabs backBehavior="history" screenOptions={options}
    screenListeners={{ tabPress: tabFeedback }}>
    <Tabs.Screen name="server" options={{ title: 'Floor Plan', headerShown: false, tabBarIcon: tabIcon(Table2) }} />
    <Tabs.Screen name="server-orders" options={{ title: 'Orders', tabBarIcon: tabIcon(ClipboardList) }} />
    <Tabs.Screen name="server-activity" options={{ title: 'Activity', tabBarIcon: tabIcon(Activity) }} />
    <Tabs.Screen name="server-settings" options={{ title: 'Profile', tabBarIcon: tabIcon(UserRound) }} />
    <Tabs.Screen name="server-service" options={{ href: null, title: 'Table service' }} />
    <Tabs.Screen name="server-order" options={{ href: null, title: 'Order details' }} />
  </Tabs>;
}
