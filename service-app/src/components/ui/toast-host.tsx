import { useEffect } from 'react';
import { View } from 'react-native';
import { Portal } from 'react-native-paper';

import { AppText } from '@/components/ui/app-text';
import { useToastStore } from '@/stores/toast';

const DURATION_MS = 2400;

/** Centred toast used for every status and error message in the app. */
export function ToastHost() {
  const message = useToastStore((state) => state.message);
  const visible = useToastStore((state) => state.visible);
  const seq = useToastStore((state) => state.seq);
  const hide = useToastStore((state) => state.hide);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(hide, DURATION_MS);
    return () => clearTimeout(timer);
  }, [visible, seq, hide]);

  if (!visible || !message) return null;

  return (
    <Portal>
      <View
        pointerEvents="none"
        className="absolute inset-0 items-center justify-center px-10"
        style={{ zIndex: 9999, elevation: 9999 }}
      >
        <View className="max-w-[320px] rounded-2xl bg-ink-900 px-5 py-3.5">
          <AppText className="text-center text-[15px] font-semibold leading-5 text-white">
            {message}
          </AppText>
        </View>
      </View>
    </Portal>
  );
}
