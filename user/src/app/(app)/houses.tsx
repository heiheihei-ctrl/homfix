import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar, IconButton } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState, LoadingBlock } from '@/components/ui/empty-state';
import { FormDialog } from '@/components/ui/form-dialog';
import { colors } from '@/constants/theme';
import {
  useCreateHouse,
  useDeleteHouse,
  useHouses,
  useSetDefaultHouse,
} from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { MAP_NAVIGATION_ENABLED, openInMaps } from '@/lib/navigation/maps';
import { toast } from '@/stores/toast';
import type { House } from '@/types';

type HouseDraft = Omit<House, 'id' | 'isDefault' | 'latitude' | 'longitude'>;

const EMPTY_DRAFT: HouseDraft = {
  label: '',
  contactName: '',
  phone: '',
  addressLine: '',
  city: '',
  state: '',
  postcode: '',
};

const inputProps = {
  mode: 'outlined' as const,
  dense: true,
  outlineStyle: { borderRadius: 14 },
  outlineColor: colors.line,
  activeOutlineColor: colors.brand,
  style: { backgroundColor: colors.surface },
};

export default function HousesScreen() {
  const { t } = useTranslation();
  const { add } = useLocalSearchParams<{ add?: string }>();
  const insets = useSafeAreaInsets();
  const housesQuery = useHouses();
  const createHouse = useCreateHouse();
  const deleteHouse = useDeleteHouse();
  const setDefault = useSetDefaultHouse();

  const [houseToDelete, setHouseToDelete] = useState<House | null>(null);
  const [formVisible, setFormVisible] = useState(add === '1');
  const [draft, setDraft] = useState<HouseDraft>(EMPTY_DRAFT);
  const houses = housesQuery.data?.items ?? [];

  const update = (key: keyof HouseDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const save = () => {
    const required: (keyof HouseDraft)[] = ['label', 'contactName', 'phone', 'addressLine', 'city'];
    if (required.some((key) => !draft[key].trim())) {
      toast(t('houses.required'));
      return;
    }
    createHouse.mutate(
      { ...draft, isDefault: houses.length === 0 },
      {
        onSuccess: () => {
          toast(t('houses.added'));
          setDraft(EMPTY_DRAFT);
          setFormVisible(false);
        },
        onError: (error) => toast(getApiErrorMessage(error)),
      },
    );
  };

  const confirmDelete = (house: House) => {
    setHouseToDelete(null);
    deleteHouse.mutate(house.id, { onSuccess: () => toast(t('houses.deleted')) });
  };

  const remove = (house: House) => {
    if (Platform.OS === 'web') return confirmDelete(house);
    setHouseToDelete(house);
  };

  return (
    <View className="flex-1 bg-sand-100">
      <AppBar
        title={t('houses.title')}
        right={
          <IconButton icon="plus" label={t('houses.add')} onPress={() => setFormVisible(true)} />
        }
      />

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 12 }}
      >
        {housesQuery.isLoading ? (
          <>
            <LoadingBlock height={110} />
            <LoadingBlock height={110} />
          </>
        ) : houses.length === 0 ? (
          <EmptyState
            icon="home-plus-outline"
            title={t('houses.empty')}
            description={t('houses.emptyHint')}
            actionLabel={t('houses.add')}
            onAction={() => setFormVisible(true)}
          />
        ) : (
          houses.map((house) => (
            <Card key={house.id}>
              <View className="flex-row items-center gap-2">
                <AppIcon name="home-outline" size={18} color={colors.brand} />
                <AppText variant="subtitle" className="flex-1">
                  {house.label}
                </AppText>
                {house.isDefault ? (
                  <Badge label={t('houses.default')} tone="brand" size="md" />
                ) : null}
              </View>
              <AppText variant="body" className="mt-2">
                {`${house.addressLine}, ${house.postcode} ${house.city}, ${house.state}`}
              </AppText>
              <AppText variant="caption" tone="muted" className="mt-1">
                {`${house.contactName} · ${house.phone}`}
              </AppText>
              <View className="mt-3 flex-row items-center gap-2 border-t border-ink-100 pt-3">
                {!house.isDefault ? (
                  <Pressable
                    onPress={() =>
                      setDefault.mutate(house.id, {
                        onSuccess: () => toast(t('houses.defaultSet')),
                      })
                    }
                    className="rounded-full border border-ink-100 px-3 py-1.5"
                  >
                    <AppText className="text-[12px] font-semibold text-ink-700">
                      {t('houses.setDefault')}
                    </AppText>
                  </Pressable>
                ) : null}
                {MAP_NAVIGATION_ENABLED && house.latitude && house.longitude ? (
                  <Pressable
                    onPress={() =>
                      void openInMaps({
                        latitude: house.latitude as number,
                        longitude: house.longitude as number,
                        label: house.label,
                      })
                    }
                    className="flex-row items-center gap-1 rounded-full border border-ink-100 px-3 py-1.5"
                  >
                    <AppIcon name="navigation-variant-outline" size={13} color={colors.ink} />
                    <AppText className="text-[12px] font-semibold text-ink-700">
                      {t('houses.navigate')}
                    </AppText>
                  </Pressable>
                ) : null}
                <View className="flex-1" />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.delete')}
                  className="h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.destructiveSurface }}
                  onPress={() => remove(house)}
                  hitSlop={8}
                >
                  <AppIcon name="trash-can-outline" size={18} color={colors.destructiveText} />
                </Pressable>
              </View>
            </Card>
          ))
        )}
      </ScrollView>

      {houseToDelete ? (
        <FormDialog
          visible
          title={t('houses.deleteConfirm')}
          onDismiss={() => setHouseToDelete(null)}
          footer={
            <View className="flex-row justify-end gap-2">
              <AppButton
                label={t('common.cancel')}
                variant="ghost"
                compact
                fullWidth={false}
                onPress={() => setHouseToDelete(null)}
              />
              <AppButton
                label={t('common.delete')}
                variant="danger"
                compact
                fullWidth={false}
                onPress={() => confirmDelete(houseToDelete)}
              />
            </View>
          }
        >
          <AppText>{houseToDelete.addressLine}</AppText>
        </FormDialog>
      ) : null}

      <FormDialog
        visible={formVisible}
        onDismiss={() => setFormVisible(false)}
        title={t('houses.add')}
        footer={
          <AppButton label={t('houses.save')} onPress={save} loading={createHouse.isPending} />
        }
      >
        <View className="gap-2">
          <TextInput
            {...inputProps}
            label={t('houses.label')}
            placeholder={t('houses.labelPlaceholder')}
            value={draft.label}
            onChangeText={update('label')}
          />
          <View className="flex-row gap-2">
            <View className="flex-1">
              <TextInput
                {...inputProps}
                label={t('houses.contactName')}
                value={draft.contactName}
                onChangeText={update('contactName')}
              />
            </View>
            <View className="flex-1">
              <TextInput
                {...inputProps}
                label={t('houses.phone')}
                value={draft.phone}
                keyboardType="phone-pad"
                onChangeText={update('phone')}
              />
            </View>
          </View>
          <TextInput
            {...inputProps}
            label={t('houses.addressLine')}
            value={draft.addressLine}
            onChangeText={update('addressLine')}
          />
          <View className="flex-row gap-2">
            <View className="flex-1">
              <TextInput
                {...inputProps}
                label={t('houses.city')}
                value={draft.city}
                onChangeText={update('city')}
              />
            </View>
            <View className="w-28">
              <TextInput
                {...inputProps}
                label={t('houses.postcode')}
                value={draft.postcode}
                keyboardType="number-pad"
                onChangeText={update('postcode')}
              />
            </View>
          </View>
          <TextInput
            {...inputProps}
            label={t('houses.state')}
            value={draft.state}
            onChangeText={update('state')}
          />
        </View>
      </FormDialog>
    </View>
  );
}
