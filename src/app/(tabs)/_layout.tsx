import { Tabs } from 'expo-router/js-tabs';

import { useColors } from '@/state/app';
import { TabBar } from '@/ui/chrome';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="closet" />
      <Tabs.Screen name="outfits" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
