import { useFonts } from 'expo-font';
import {
  DarkTheme,
  Stack,
  ThemeProvider,
  type ErrorBoundaryProps,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import 'react-native-reanimated';

import { PinGate } from '../src/components/PinGate';

const CHUNK_RELOAD_KEY = 'pfn_chunk_reload_at';

function isChunkLoadError(error: Error): boolean {
  const text = `${error.name ?? ''} ${error.message ?? ''}`;
  return (
    text.includes('AsyncRequireError') ||
    text.includes('ChunkLoadError') ||
    text.includes('Loading module') ||
    text.includes('Loading chunk')
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const [reloading, setReloading] = useState(false);
  const chunkError = isChunkLoadError(error);

  useEffect(() => {
    if (!chunkError || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    try {
      const lastReload = Number(
        window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0',
      );
      const now = Date.now();
      if (now - lastReload >= 15000) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
        setReloading(true);
        window.location.reload();
      }
    } catch {
      // Ignore storage restriction errors and show manual reload button
    }
  }, [chunkError]);

  function handleHardReload() {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    void retry();
  }

  return (
    <View style={errorStyles.container}>
      <View style={errorStyles.card}>
        <Text style={errorStyles.eyebrow}>
          {chunkError ? 'APP UPDATE' : 'SYSTEM NOTICE'}
        </Text>
        <Text style={errorStyles.title}>
          {reloading
            ? 'กำลังโหลดเวอร์ชันล่าสุด...'
            : chunkError
              ? 'แอปมีการอัปเดตเวอร์ชันใหม่'
              : 'เกิดข้อผิดพลาดในการโหลดหน้า'}
        </Text>
        <Text style={errorStyles.desc}>
          {reloading
            ? 'กรุณารอสักครู่ ระบบกำลังรีเฟรชไฟล์หน้าเว็บให้ตรงกับเวอร์ชันล่าสุด'
            : chunkError
              ? 'ไฟล์หน้าเว็บในแคชเป็นเวอร์ชันเก่า กดปุ่มด้านล่างเพื่อรีเฟรชเป็นเวอร์ชันล่าสุด (ข้อมูลของคุณไม่หาย)'
              : error.message || 'ไม่สามารถแสดงผลหน้านี้ได้ในขณะนี้'}
        </Text>

        {!reloading && (
          <View style={errorStyles.actions}>
            <Pressable
              style={errorStyles.primaryBtn}
              onPress={handleHardReload}
            >
              <Text style={errorStyles.primaryBtnText}>
                รีเฟรชโหลดเวอร์ชันล่าสุด
              </Text>
            </Pressable>

            <Pressable
              style={errorStyles.secondaryBtn}
              onPress={() => void retry()}
            >
              <Text style={errorStyles.secondaryBtnText}>ลองใหม่</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0B0B0E',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 22,
    padding: 24,
  },
  eyebrow: {
    color: '#E8CC6F',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 8,
  },
  title: {
    color: '#F5F5F7',
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 10,
  },
  desc: {
    color: '#8E8E98',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 20,
  },
  actions: {
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: '#E8CC6F',
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: '#111115',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#F5F5F7',
    fontSize: 13,
    fontWeight: '600',
  },
});

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  anchor: '(tabs)',
};

const APP_DARK_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#000000',
    card: '#09090B',
    text: '#F5F5F7',
    border: '#1F1F26',
    primary: '#D4AF37',
  },
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  return (
    <ThemeProvider value={APP_DARK_THEME}>
      <PinGate>
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: '#000000' },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
        </Stack>
      </PinGate>
    </ThemeProvider>
  );
}
