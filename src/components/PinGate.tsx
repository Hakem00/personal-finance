import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { LUXURY_THEME as T } from '../constants/luxury-theme';
import {
  getPinLockState,
  PIN_LENGTH,
  unlockWithRecoveryCode,
  verifyPin,
  type PinLockState,
} from '../services/pin-lock';
import { PinPad } from './PinPad';

interface PinGateContextValue {
  pinState: PinLockState;
  lockNow: () => void;
  refreshPinState: () => Promise<PinLockState>;
}

const DEFAULT_PIN_STATE: PinLockState = {
  enabled: false,
  hasRecoveryCode: false,
  autoLockMinutes: 1,
  failedAttempts: 0,
  lockedUntil: null,
};

const PinGateContext = createContext<PinGateContextValue>({
  pinState: DEFAULT_PIN_STATE,
  lockNow: () => {},
  refreshPinState: async () => DEFAULT_PIN_STATE,
});

export function usePinGate(): PinGateContextValue {
  return useContext(PinGateContext);
}

export function PinGate({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [pinState, setPinState] = useState<PinLockState>(DEFAULT_PIN_STATE);
  const [isLocked, setIsLocked] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);

  const backgroundedAtRef = useRef<number | null>(null);
  const pinStateRef = useRef<PinLockState>(DEFAULT_PIN_STATE);
  pinStateRef.current = pinState;

  const refreshPinState = useCallback(async (): Promise<PinLockState> => {
    if (typeof indexedDB === 'undefined') {
      return DEFAULT_PIN_STATE;
    }

    try {
      const next = await getPinLockState();
      setPinState(next);
      if (!next.enabled) {
        setIsLocked(false);
      }
      return next;
    } catch {
      return DEFAULT_PIN_STATE;
    }
  }, []);

  // Initial check before revealing app content (prevents balance flash)
  useEffect(() => {
    let active = true;

    async function init() {
      if (typeof indexedDB === 'undefined') {
        if (active) setReady(true);
        return;
      }

      try {
        const state = await getPinLockState();
        if (!active) return;

        setPinState(state);
        if (state.enabled) {
          setIsLocked(true);
          if (state.lockedUntil && state.lockedUntil > Date.now()) {
            setCooldownSeconds(
              Math.ceil((state.lockedUntil - Date.now()) / 1000),
            );
          }
        }
      } catch {
        // Fail open only if IndexedDB itself is unavailable.
      } finally {
        if (active) setReady(true);
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, []);

  const lockNow = useCallback(() => {
    if (!pinStateRef.current.enabled) return;
    setPinInput('');
    setErrorText(null);
    setRecoveryMode(false);
    setRecoveryInput('');
    setRecoveryError(null);
    setIsLocked(true);
  }, []);

  // Auto-lock when app returns from background
  useEffect(() => {
    const handleBackground = () => {
      if (pinStateRef.current.enabled) {
        backgroundedAtRef.current = Date.now();
      }
    };

    const handleForeground = () => {
      const state = pinStateRef.current;
      if (!state.enabled || backgroundedAtRef.current === null) {
        return;
      }

      const elapsedMs = Date.now() - backgroundedAtRef.current;
      backgroundedAtRef.current = null;

      if (state.autoLockMinutes < 0) {
        return; // Launch-only mode
      }

      const thresholdMs = state.autoLockMinutes * 60 * 1000;
      if (elapsedMs >= thresholdMs) {
        lockNow();
      }
    };

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          handleBackground();
        } else if (document.visibilityState === 'visible') {
          handleForeground();
        }
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        handleBackground();
      } else if (nextState === 'active') {
        handleForeground();
      }
    });

    return () => {
      sub.remove();
    };
  }, [lockNow]);

  // Countdown timer during temporary brute-force cooldown
  useEffect(() => {
    if (cooldownSeconds <= 0) return;

    const timer = setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          setErrorText(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // Auto-verify once 6 digits are entered
  const handlePinChange = useCallback(
    (nextValue: string) => {
      if (checking || cooldownSeconds > 0) return;
      setPinInput(nextValue);
      if (errorText) setErrorText(null);

      if (nextValue.length === PIN_LENGTH) {
        setChecking(true);
        // Yield 1 frame so the 6th gold dot renders before hashing
        setTimeout(() => {
          void (async () => {
            try {
              const result = await verifyPin(nextValue);
              if (result.success) {
                setPinInput('');
                setErrorText(null);
                setCooldownSeconds(0);
                setIsLocked(false);
                await refreshPinState();
              } else {
                setPinInput('');
                setErrorText(result.error ?? 'รหัส PIN ไม่ถูกต้อง');
                if (result.lockedUntil && result.lockedUntil > Date.now()) {
                  setCooldownSeconds(
                    Math.ceil((result.lockedUntil - Date.now()) / 1000),
                  );
                }
              }
            } catch {
              setPinInput('');
              setErrorText('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองใหม่');
            } finally {
              setChecking(false);
            }
          })();
        }, 30);
      }
    },
    [checking, cooldownSeconds, errorText, refreshPinState],
  );

  async function handleRecoveryUnlock() {
    if (recovering) return;
    setRecoveryError(null);
    setRecovering(true);

    try {
      await unlockWithRecoveryCode(recoveryInput);
      const updated = await refreshPinState();
      setPinState(updated);
      setIsLocked(false);
      setRecoveryMode(false);
      setRecoveryInput('');
      setPinInput('');
      setErrorText(null);
      setCooldownSeconds(0);
    } catch (err) {
      setRecoveryError(
        err instanceof Error ? err.message : 'รหัสกู้คืนไม่ถูกต้อง',
      );
    } finally {
      setRecovering(false);
    }
  }

  return (
    <PinGateContext.Provider
      value={{
        pinState,
        lockNow,
        refreshPinState,
      }}
    >
      <View style={styles.root}>
        {ready ? (
          children
        ) : (
          <View style={styles.bootCover}>
            <ActivityIndicator color={T.goldLight} />
          </View>
        )}

        {ready && isLocked && (
          <View style={styles.lockOverlay}>
            <ScrollView
              contentContainerStyle={styles.lockScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.lockCard}>
                <View style={styles.lockIconCircle}>
                  <Text style={styles.lockIconText}>🔒</Text>
                </View>

                <Text style={styles.brandText}>PERSONAL FINANCE</Text>

                {!recoveryMode ? (
                  <>
                    <Text style={styles.lockTitle}>กรุณาใส่รหัส PIN</Text>
                    <Text style={styles.lockSubtitle}>
                      {cooldownSeconds > 0
                        ? `กรุณารอ ${cooldownSeconds} วินาทีก่อนลองใหม่อีกครั้ง`
                        : 'กรอกตัวเลข 6 หลักเพื่อปลดล็อกข้อมูลของคุณ'}
                    </Text>

                    <PinPad
                      value={pinInput}
                      onChange={handlePinChange}
                      disabled={checking || cooldownSeconds > 0}
                      errorText={
                        cooldownSeconds > 0
                          ? `ล็อกชั่วคราว ${cooldownSeconds} วินาที`
                          : errorText
                      }
                      active={isLocked && !recoveryMode}
                    />

                    {pinState.hasRecoveryCode && (
                      <Pressable
                        onPress={() => {
                          setRecoveryMode(true);
                          setRecoveryError(null);
                          setRecoveryInput('');
                        }}
                        style={styles.forgotButton}
                      >
                        <Text style={styles.forgotText}>
                          ลืมรหัส PIN? ใช้รหัสกู้คืนฉุกเฉิน
                        </Text>
                      </Pressable>
                    )}
                  </>
                ) : (
                  <View style={styles.recoveryBox}>
                    <Text style={styles.lockTitle}>กู้คืนด้วยรหัสฉุกเฉิน</Text>
                    <Text style={styles.lockSubtitle}>
                      กรอกรหัสกู้คืนที่ได้รับตอนตั้งค่า PIN เพื่อปลดล็อกและปิดรหัส PIN เดิม (ข้อมูลทั้งหมดของคุณจะไม่หาย)
                    </Text>

                    <TextInput
                      value={recoveryInput}
                      onChangeText={setRecoveryInput}
                      placeholder="PFN-XXXX-XXXX"
                      placeholderTextColor={T.textMuted}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      style={styles.recoveryInput}
                    />

                    {!!recoveryError && (
                      <Text style={styles.recoveryErrorText}>
                        {recoveryError}
                      </Text>
                    )}

                    <View style={styles.recoveryActions}>
                      <Pressable
                        onPress={() => {
                          setRecoveryMode(false);
                          setRecoveryError(null);
                        }}
                        disabled={recovering}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>
                          กลับไปใส่ PIN
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => void handleRecoveryUnlock()}
                        disabled={recovering}
                        style={styles.primaryButton}
                      >
                        {recovering ? (
                          <ActivityIndicator color="#000000" />
                        ) : (
                          <Text style={styles.primaryButtonText}>
                            ปลดล็อกแอป
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  </View>
                )}

                <Text style={styles.offlineHint}>
                  ยืนยันรหัสบนอุปกรณ์ของคุณเท่านั้น · Offline 100%
                </Text>
              </View>
            </ScrollView>
          </View>
        )}
      </View>
    </PinGateContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: T.bg,
  },
  bootCover: {
    flex: 1,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: T.bg,
    zIndex: 9999,
  },
  lockScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  lockCard: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
  },
  lockIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: T.goldSoft,
    borderWidth: 1,
    borderColor: T.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  lockIconText: {
    fontSize: 22,
  },
  brandText: {
    color: T.goldLight,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.4,
    marginBottom: 8,
  },
  lockTitle: {
    color: T.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  lockSubtitle: {
    color: T.textMuted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
    lineHeight: 20,
  },
  forgotButton: {
    marginTop: 24,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  forgotText: {
    color: T.goldLight,
    fontSize: 12,
    fontWeight: '600',
  },
  recoveryBox: {
    width: '100%',
    alignItems: 'center',
  },
  recoveryInput: {
    width: '100%',
    backgroundColor: '#111115',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: T.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 2,
  },
  recoveryErrorText: {
    color: T.negative,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 10,
    textAlign: 'center',
  },
  recoveryActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 18,
  },
  secondaryButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: T.text,
    fontSize: 13,
    fontWeight: '600',
  },
  primaryButton: {
    flex: 1,
    backgroundColor: T.goldLight,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  offlineHint: {
    color: '#52525B',
    fontSize: 11,
    marginTop: 28,
    textAlign: 'center',
  },
});
