import { Tabs } from 'expo-router';
import { ClipboardList, Ellipsis, LayoutGrid, Map, Utensils } from 'lucide-react-native';

import { tabFeedback, tabIcon, useTabOptions } from '../../src/components/mobileTabs';

export const unstable_settings = { initialRouteName: 'owner' };

export default function OwnerLayout() {
  const options = useTabOptions();
  return <Tabs backBehavior="history" screenOptions={options}
    screenListeners={{ tabPress: tabFeedback }}>
    <Tabs.Screen name="owner" options={{ title: 'Overview', tabBarIcon: tabIcon(LayoutGrid) }} />
    <Tabs.Screen name="floor-plan" options={{ title: 'Floor Plan', headerShown: false, tabBarIcon: tabIcon(Map) }} />
    <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: tabIcon(ClipboardList) }} />
    <Tabs.Screen name="menu" options={{ title: 'Menu', tabBarIcon: tabIcon(Utensils) }} />
    <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarLabel: 'More', tabBarIcon: tabIcon(Ellipsis) }} />
    <Tabs.Screen name='employees' options={{ href: null, title: 'Employees' }} />
    <Tabs.Screen name='restaurant-settings' options={{ href: null, title: 'Restaurant Settings' }} />
    <Tabs.Screen name="modules/[module]" options={{ href: null, title: 'Restaurant tools' }} />
    <Tabs.Screen name="owner-service" options={{ href: null, title: 'Table service' }} />
    <Tabs.Screen name="owner-order" options={{ href: null, title: 'Order details' }} />
    <Tabs.Screen name="qr-menu" options={{ href: null, title: 'QR Menu' }} />
    <Tabs.Screen name="local-menu" options={{ href: null, title: 'Local customer preview' }} />
    <Tabs.Screen name="reports" options={{ href: null, title: 'Reports' }} />
  </Tabs>;
}






