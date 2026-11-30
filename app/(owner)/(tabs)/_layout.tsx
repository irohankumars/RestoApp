import { Tabs } from 'expo-router';
import { ClipboardList, Ellipsis, LayoutGrid, Map, Utensils } from 'lucide-react-native';

import { tabFeedback, tabIcon, useTabOptions } from '../../../src/components/mobileTabs';
export default function OwnerLayout() {
  const options = useTabOptions();
  return <Tabs backBehavior="history" screenOptions={options}
    screenListeners={{ tabPress: tabFeedback }}>
    <Tabs.Screen name="owner" options={{ title: 'Overview', tabBarIcon: tabIcon(LayoutGrid) }} />
    <Tabs.Screen name="floor-plan" options={{ title: 'Floor Plan', headerShown: false, tabBarIcon: tabIcon(Map) }} />
    <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: tabIcon(ClipboardList) }} />
    <Tabs.Screen name="menu" options={{ title: 'Menu', tabBarIcon: tabIcon(Utensils) }} />
    <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarLabel: 'More', tabBarIcon: tabIcon(Ellipsis) }} />
  </Tabs>;
}
