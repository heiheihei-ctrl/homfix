import { useState } from 'react';
import { View } from 'react-native';
import { Button, Menu, TextInput } from 'react-native-paper';

import { AppText } from '@/components/ui/app-text';
import { RemoteImage } from '@/components/ui/remote-image';
import { formatCurrency } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { materialSubtotalCents } from '@/lib/material-pricing';
import type { CatalogMaterial, MaterialLine } from '@/types';

const MATERIAL_LOGO = require('../../assets/images/homfix-brand-mark.png') as number;

const fields = ['kind', 'category', 'name', 'brand', 'model', 'supplier'] as const;
type Field = (typeof fields)[number];

export function MaterialPickerForm({
  catalog,
  initial,
  onPick,
}: {
  catalog: CatalogMaterial[];
  initial?: MaterialLine;
  onPick: (line: MaterialLine) => void;
}) {
  const { t, tl, locale } = useLocalized();
  const [selected, setSelected] = useState<Partial<Record<Field, string>>>(() => {
    const match = catalog.find((item) => item.id === initial?.id);
    return match ? Object.fromEntries(fields.map((field) => [field, match[field] ?? ''])) : {};
  });
  const [quantity, setQuantity] = useState(() => String(initial?.quantity ?? 1));
  const [openField, setOpenField] = useState<Field>();
  const matchesSelection = (item: CatalogMaterial, keys: readonly Field[]) =>
    keys.every((field) => (item[field] ?? '') === selected[field]);
  const selectors = fields.map((field, index) => {
    const previous = fields.slice(0, index);
    const candidates = catalog.filter((item) => matchesSelection(item, previous));
    return {
      field,
      index,
      value: selected[field],
      options: [...new Set(candidates.map((item) => item[field] ?? ''))],
      enabled: previous.every((key) => selected[key] !== undefined),
    };
  });
  const material = catalog.find((item) => matchesSelection(item, fields));
  const validQuantity = /^\d{1,3}$/.test(quantity) && Number(quantity) > 0;
  const subtotal = validQuantity ? materialSubtotalCents(material?.unitPrice, Number(quantity)) : undefined;
  const labelFor = (field: Field, value: string) => {
    if (field === 'kind') return t('materialSelection.' + value);
    if (field === 'name' || field === 'model' || field === 'category') {
      const key = `${field}Text` as const;
      const match = catalog.find((item) => item[field] === value);
      const label = tl(match?.[key]);
      if (label) return label;
    }
    return value || t('materialSelection.unspecified');
  };

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap justify-between gap-y-3">
        {selectors.map(({ field, index, value, options, enabled }) => (
          <View key={field} className="w-[48%] min-w-0 gap-1">
            <AppText variant="label">{t('materialSelection.' + field)}</AppText>
            <Menu
              visible={openField === field}
              onDismiss={() => setOpenField(undefined)}
              anchor={
                <Button
                  mode="outlined"
                  disabled={!enabled || options.length === 0}
                  icon="chevron-down"
                  onPress={() => setOpenField(field)}
                >
                  {value === undefined ? t('materialSelection.choose') : labelFor(field, value)}
                </Button>
              }
            >
              {options.map((option) => (
                <Menu.Item
                  key={option}
                  title={labelFor(field, option)}
                  onPress={() => {
                    setOpenField(undefined);
                    setSelected((current) => ({
                      ...Object.fromEntries(
                        fields.slice(0, index).map((key) => [key, current[key]]),
                      ),
                      [field]: option,
                    }));
                  }}
                />
              ))}
            </Menu>
          </View>
        ))}
      </View>
      {material ? (
        <View className="flex-row items-center gap-3 rounded-xl bg-steel-100 p-3">
          <RemoteImage
            preview
            key={material.id}
            uri={material.images?.[0]}
            fallbackSource={MATERIAL_LOGO}
            style={{ width: 52, height: 52, borderRadius: 8 }}
            accessibilityLabel={material.name}
          />
          <View className="flex-1 gap-1">
            <AppText weight="bold">{labelFor('name', material.name)}</AppText>
            <AppText variant="caption" tone="muted">
              {t('materialSelection.unitPrice', {
                price: formatCurrency(material.unitPrice, locale),
                unit: material.unit,
              })}
            </AppText>
          </View>
        </View>
      ) : null}
      <TextInput
        mode="outlined"
        label={t('materialSelection.quantity')}
        value={quantity}
        onChangeText={setQuantity}
        keyboardType="number-pad"
        maxLength={3}
      />
      {material ? (
        <View className="flex-row items-center justify-between gap-3">
          <AppText variant="label">{t('materialSelection.subtotal')}</AppText>
          <AppText weight="bold" tone="brand" accessibilityLiveRegion="polite">
            {subtotal === undefined ? '—' : formatCurrency(subtotal / 100, locale)}
          </AppText>
        </View>
      ) : null}
      <Button
        mode="contained"
        disabled={!material || !validQuantity}
        onPress={() => {
          if (material && validQuantity) onPick({ ...material, quantity: Number(quantity) });
        }}
      >
        {t(initial ? 'common.save' : 'materialSelection.addToList')}
      </Button>
    </View>
  );
}
