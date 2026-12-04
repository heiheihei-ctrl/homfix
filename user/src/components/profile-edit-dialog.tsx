import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { TextInput } from 'react-native-paper';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { FormDialog } from '@/components/ui/form-dialog';
import { resolveAssetUrl, userAvatarUrl } from '@/components/ui/remote-image';
import { useUpdateProfile } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { toast } from '@/stores/toast';
import type { User } from '@/types';

const MAX_AVATAR_BASE64_LENGTH = 900_000;
const MAX_DISPLAY_NAME_LENGTH = 60;

export function ProfileEditDialog({ user, onDismiss }: { user: User; onDismiss: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const update = useUpdateProfile();
  const busy = picking || update.isPending;

  const pickAvatar = async () => {
    setPicking(true);
    setError('');
    try {
      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        base64: true,
        quality: 0.55,
      });
      if (selection.canceled) return;

      const encoded = selection.assets?.[0]?.base64;
      const mime = encoded?.startsWith('iVBORw0KGgo')
        ? 'image/png'
        : encoded?.startsWith('/9j/')
          ? 'image/jpeg'
          : null;
      if (!encoded || !mime || encoded.length > MAX_AVATAR_BASE64_LENGTH) {
        setError(t('profile.avatarInvalid'));
        return;
      }
      setAvatar(`data:${mime};base64,${encoded}`);
    } catch {
      setError(t('profile.avatarInvalid'));
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    const displayName = name.trim();
    if (!displayName || busy) return;
    setError('');
    try {
      await update.mutateAsync({ name: displayName, ...(avatar ? { avatar } : {}) });
      toast(t('profile.saved'));
      onDismiss();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError));
    }
  };

  return (
    <FormDialog
      visible
      title={t('profile.edit')}
      onDismiss={() => { if (!busy) onDismiss(); }}
      footer={
        <AppButton
          label={t('common.save')}
          onPress={() => void save()}
          disabled={picking || !name.trim() || (!avatar && name.trim() === user.name)}
          loading={update.isPending}
        />
      }
    >
      <View className="gap-3">
        <View className="items-center gap-2">
          <Image
            source={{ uri: avatar ?? resolveAssetUrl(user.avatar) ?? userAvatarUrl(user.id) }}
            contentFit="cover"
            style={{ width: 80, height: 80, borderRadius: 40 }}
          />
          <AppButton
            variant="outline"
            compact
            fullWidth={false}
            label={t('profile.changeAvatar')}
            disabled={busy}
            onPress={() => void pickAvatar()}
          />
        </View>
        <TextInput
          mode="outlined"
          label={t('profile.displayName')}
          value={name}
          maxLength={MAX_DISPLAY_NAME_LENGTH}
          editable={!busy}
          onChangeText={setName}
        />
        {error ? <AppText accessibilityRole="alert" tone="danger">{error}</AppText> : null}
      </View>
    </FormDialog>
  );
}
