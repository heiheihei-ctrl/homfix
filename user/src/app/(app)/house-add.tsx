import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { TextInput, type TextInputProps } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppText } from '@/components/ui/app-text';
import { useCreateHouse, useHouses } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';

const initialDraft = {
  addressLine: '',
  unit: '',
  postcode: '',
  city: '',
  state: '',
  label: '',
  contactName: '',
  phone: '',
};

function HouseField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View className="gap-1.5">
      <AppText variant="label">{label}</AppText>
      <TextInput
        {...props}
        accessibilityLabel={label}
        mode="outlined"
        dense
        outlineStyle={{ borderRadius: 12 }}
        outlineColor={authColors.line}
        activeOutlineColor={authColors.teal}
        style={{ backgroundColor: authColors.white }}
      />
    </View>
  );
}

export default function AddHouseScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const houses = useHouses();
  const create = useCreateHouse();
  const [draft, setDraft] = useState(initialDraft);
  const [error, setError] = useState<string>();
  const field = (key: keyof typeof initialDraft) => ({
    value: draft[key],
    onChangeText: (value: string) => setDraft((previous) => ({ ...previous, [key]: value })),
  });
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(routes.houses);
  };

  const save = () => {
    const { addressLine, unit, city, state, postcode, label, contactName, phone } = draft;
    if (![addressLine, city, state, postcode, contactName, phone].every((value) => value.trim())) {
      setError(t('houses.required'));
      return;
    }
    setError(undefined);
    create.mutate(
      {
        addressLine: [unit.trim(), addressLine.trim()].filter(Boolean).join(', '),
        city: city.trim(),
        state: state.trim(),
        postcode: postcode.trim(),
        label: label.trim() || t('houses.defaultLabel'),
        contactName: contactName.trim(),
        phone: phone.trim(),
        isDefault: houses.data?.items.length === 0,
      },
      {
        onSuccess: (house) => {
          toast(t('houses.added'));
          if (serviceId) router.dismissTo(routes.booking(serviceId, house.id));
          else back();
        },
        onError: (cause) => setError(getApiErrorMessage(cause)),
      },
    );
  };

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t('houses.add')} onBack={back} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
      >
        <View className="gap-3 rounded-3xl bg-white p-4">
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('houses.formHint')}
          </AppText>
          <HouseField label={t('houses.country')} value={t('houses.malaysia')} editable={false} />
          <HouseField
            {...field('addressLine')}
            label={t('houses.streetAddress')}
            autoComplete="street-address"
          />
          <HouseField {...field('unit')} label={t('houses.addressUnit')} />
          <View className="flex-row gap-3">
            <View className="flex-1">
              <HouseField
                {...field('postcode')}
                label={t('houses.postcode')}
                autoComplete="postal-code"
                keyboardType="number-pad"
              />
            </View>
            <View className="flex-1">
              <HouseField {...field('city')} label={t('houses.city')} />
            </View>
          </View>
          <HouseField {...field('label')} label={t('houses.optionalLabel')} />
          <HouseField
            {...field('contactName')}
            label={t('booking.contactName')}
            autoComplete="name"
          />
          <HouseField
            {...field('phone')}
            label={t('booking.contactPhone')}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          <HouseField {...field('state')} label={t('houses.state')} />
          {error ? (
            <AppText accessibilityRole="alert" style={{ color: authColors.error }}>
              {error}
            </AppText>
          ) : null}
        </View>
      </ScrollView>
      <View
        className="border-t bg-white px-4 pt-3"
        style={{ borderColor: authColors.tint, paddingBottom: insets.bottom + 12 }}
      >
        <AuthPrimaryButton
          label={t(serviceId ? 'houses.saveAndUse' : 'houses.save')}
          disabled={create.isPending}
          onPress={save}
        />
      </View>
    </View>
  );
}
