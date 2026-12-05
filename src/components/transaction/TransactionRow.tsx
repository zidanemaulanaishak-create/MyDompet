import React from 'react';
import { View, Text } from 'react-native';
import { Iconify } from 'react-native-iconify';
import AnimatedPressable from '@/components/ui/AnimatedPressable';
import { TransactionItem } from '@/data/dummyData';
import {
  getCategoryColor,
  getTransactionIcon,
  itemType,
  resolveCategory,
} from '@/constants/categoryVisuals';
import { getThemeColors } from '@/constants/colors';
import { useTheme } from '@/context/theme-context';
import { formatMoney } from '@/utils/money';

interface RowProps {
  item: TransactionItem;
  onPress?: (item: TransactionItem) => void;
  onLongPress?: (item: TransactionItem) => void;
  subtitle?: string;
}

export function TransactionRow({ item, onPress, onLongPress, subtitle }: RowProps) {
  const { isDark, accent } = useTheme();
  const palette = getThemeColors(isDark ? 'dark' : 'light', accent);
  const type = itemType(item);
  const category = resolveCategory(item);
  const bgColor = getCategoryColor(item);
  const icon = getTransactionIcon(item);

  const amount =
    item.amountValue != null
      ? formatMoney(item.amountValue, item.currency, type)
      : item.amount;

  return (
    <AnimatedPressable
      className="flex-row items-center px-4 py-3"
      activeOpacity={0.7}
      onPress={() => onPress?.(item)}
      onLongPress={() => onLongPress?.(item)}
    >
      <View
        className="w-[42px] h-[42px] rounded-full items-center justify-center mr-3"
        style={{ backgroundColor: bgColor }}
      >
        <Iconify icon={icon} size={22} />
      </View>
      <View className="flex-1 pr-2">
        <Text className="text-lg font-semibold" style={{ color: palette.textDark }} numberOfLines={1}>
          {item.name}
        </Text>
        <Text className="text-lg mt-0.5" style={{ color: palette.textMuted }} numberOfLines={1}>
          {subtitle ?? category?.label ?? item.category ?? ''}
        </Text>
      </View>
      <Text
        className="text-lg font-semibold"
        style={{ color: type === 'income' ? palette.green : palette.red }}
        numberOfLines={1}
      >
        {amount}
      </Text>
    </AnimatedPressable>
  );
}