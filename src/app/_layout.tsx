import { BodoniModa_400Regular } from '@expo-google-fonts/bodoni-moda/400Regular';
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProvider, useApp } from '@/state/app';
import { SplashOverlay } from '@/ui/chrome';
import { Banner, Screen } from '@/ui/components';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Root({ fontsReady }: { fontsReady: boolean }) {
  const app = useApp();
  const c = app.colors;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={app.scheme === 'dark' ? 'light' : 'dark'} />
      {fontsReady && app.loadError ? (
        <Screen>
          <View style={{ padding: 24 }}>
            <Banner tone="error" text={`Sara couldn't open your closet on this device: ${app.loadError}`} action={{ label: 'Try again', onPress: app.retryLoad }} />
          </View>
        </Screen>
      ) : fontsReady ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add/index" options={{ presentation: 'modal' }} />
          <Stack.Screen name="add/camera" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="add/scan" options={{ presentation: 'fullScreenModal' }} />
          {/* Cropping drags corners; a swipeable sheet would close mid-drag, so these can't be swiped away. */}
          <Stack.Screen name="add/photo" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="add/review" options={{ gestureEnabled: false }} />
          <Stack.Screen name="tryon" options={{ presentation: 'modal' }} />
          <Stack.Screen name="outfit-board" options={{ presentation: 'modal' }} />
          <Stack.Screen name="plans" options={{ presentation: 'modal' }} />
          <Stack.Screen name="measurements" options={{ presentation: 'modal' }} />
        </Stack>
      ) : null}
      <SplashOverlay ready={fontsReady && app.ready} />
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({ BodoniModa_400Regular, Inter_300Light, Inter_400Regular, Inter_500Medium });
  const fontsReady = loaded || !!error; // a font failure falls back to system fonts rather than blocking the app
  useEffect(() => {
    // The native splash is plain black; hand over to the JS start screen (same black) immediately.
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
      <SafeAreaProvider>
        <AppProvider>
          <Root fontsReady={fontsReady} />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
