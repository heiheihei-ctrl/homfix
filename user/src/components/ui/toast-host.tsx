import { Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToastStore } from '@/stores/toast';

const DURATION_MS = 2600;

export function ToastHost() {
  const message = useToastStore((state) => state.message);
  const visible = useToastStore((state) => state.visible);
  const hide = useToastStore((state) => state.hide);
  const insets = useSafeAreaInsets();

  return (
    <Snackbar
      visible={visible && Boolean(message)}
      onDismiss={hide}
      duration={DURATION_MS}
      style={{ marginBottom: insets.bottom + 72, borderRadius: 16 }}
      action={{ label: 'OK', onPress: hide, textColor: '#B0DFC1' }}
    >
      {message ?? ''}
    </Snackbar>
  );
}
