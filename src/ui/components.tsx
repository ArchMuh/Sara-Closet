/**
 * Minimal editorial UI kit: square corners, hairlines, uppercase thin labels, inverse primary buttons.
 */
import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import type { PhotoRef } from '../core/types';
import { t } from '../i18n';
import { photoSource } from '../services/photos';
import { useColors } from '../state/app';
import { Icon, type IconName } from './icons';
import { HIT, space, type } from './theme';

type Variant = keyof typeof type;

export function Txt({ variant = 'body', muted, color, style, ...rest }: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const c = useColors();
  return (
    <Text
      {...rest}
      maxFontSizeMultiplier={1.6}
      style={[type[variant] as TextStyle, { color: color ?? (muted ? c.textMuted : c.text), writingDirection: 'auto' }, style]}
    />
  );
}

export function Screen({ children, edges = ['top'], style }: { children: ReactNode; edges?: Edge[]; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: c.bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function Hairline({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.hairline, alignSelf: 'stretch' }, style]} />;
}

export function Header({ title, onBack, right, backIcon = 'back' }: { title?: string; onBack?: () => void; right?: ReactNode; backIcon?: IconName }) {
  const c = useColors();
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('common.back')} hitSlop={8} style={styles.iconBtn}>
            <Icon name={backIcon} color={c.text} size={22} />
          </Pressable>
        ) : null}
      </View>
      <Txt variant="labelStrong" numberOfLines={1} accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
        {title ?? ''}
      </Txt>
      <View style={[styles.headerSide, { justifyContent: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function IconButton({ name, label, onPress, size = 22, disabled, color }: { name: IconName; label: string; onPress: () => void; size?: number; disabled?: boolean; color?: string }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      style={({ pressed }) => [styles.iconBtn, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}
    >
      <Icon name={name} color={color ?? c.text} size={size} />
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'outline',
  icon,
  disabled,
  busy,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'text' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const primary = variant === 'primary';
  const fg = primary ? c.inverseText : variant === 'danger' ? c.danger : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [
        styles.button,
        variant === 'text' && styles.textButton,
        primary && { backgroundColor: c.inverseBg },
        (variant === 'outline' || variant === 'danger') && { borderWidth: 1, borderColor: variant === 'danger' ? c.danger : c.text },
        { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
        style,
      ]}
    >
      {busy ? <Spinner size={16} color={fg} /> : icon ? <Icon name={icon} color={fg} size={20} /> : null}
      <Txt variant="labelStrong" color={fg} style={variant === 'text' ? { textDecorationLine: 'underline' } : undefined}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Selectable option. `suggested` adds a small accent dot (an on-device suggestion). */
export function Chip({ label, selected, onPress, suggested, swatch }: { label: string; selected: boolean; onPress: () => void; suggested?: boolean; swatch?: string }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={suggested ? `${label}, ${t('review.suggested')}` : label}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: selected ? c.text : c.hairline, backgroundColor: selected ? c.inverseBg : 'transparent', opacity: pressed ? 0.6 : 1 },
      ]}
    >
      {swatch ? <View style={[styles.swatch, { backgroundColor: swatch, borderColor: c.hairline }]} /> : null}
      <Txt variant="small" color={selected ? c.inverseText : c.text}>
        {label}
      </Txt>
      {suggested ? <View style={[styles.dot, { backgroundColor: c.accent }]} /> : null}
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

/** Section title in the `|01| TITLE` style. */
export function Numbered({ n, label, right }: { n?: number; label: string; right?: ReactNode }) {
  return (
    <View style={styles.numbered}>
      {n != null ? (
        <Txt variant="small" muted>
          |{String(n).padStart(2, '0')}|
        </Txt>
      ) : null}
      <Txt variant="labelStrong" accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 0 }}>
        {label}
      </Txt>
      <View style={{ flex: 1, alignItems: 'flex-end', minWidth: 0 }}>{right}</View>
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  note,
  autoCapitalize = 'sentences',
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (s: string) => void;
  placeholder?: string;
  note?: string;
  autoCapitalize?: 'none' | 'sentences' | 'characters' | 'words';
  keyboardType?: 'default' | 'number-pad' | 'url';
  multiline?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="small" muted>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        keyboardType={keyboardType}
        multiline={multiline}
        accessibilityLabel={label}
        style={[styles.input, type.body, { color: c.text, borderBottomColor: c.text, textAlign: 'auto' } as TextStyle]}
      />
      {note ? (
        <Txt variant="small" color={c.accent}>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

export function Toggle({ label, value, onValueChange, sub }: { label: string; value: boolean; onValueChange: (v: boolean) => void; sub?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => onValueChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }} style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="label">{label}</Txt>
        {sub ? (
          <Txt variant="small" muted>
            {sub}
          </Txt>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: c.text, false: c.hairline }}
        thumbColor={c.bg}
        ios_backgroundColor={c.hairline}
        accessibilityLabel={label}
      />
    </Pressable>
  );
}

/** Thin rotating arc. */
export function Spinner({ size = 20, color }: { size?: number; color?: string }) {
  const c = useColors();
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 2 A10 10 0 0 1 22 12" stroke={color ?? c.text} strokeWidth={1.2} fill="none" />
      </Svg>
    </Animated.View>
  );
}

export function Loading({ label, style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.loading, style]} accessibilityRole="progressbar" accessibilityLabel={label ?? t('common.loading')}>
      <Spinner />
      <Txt variant="label">{label ?? t('common.loading')}</Txt>
    </View>
  );
}

export function Banner({ text, tone = 'info', action }: { text: string; tone?: 'info' | 'warn' | 'error'; action?: { label: string; onPress: () => void } }) {
  const c = useColors();
  const color = tone === 'error' ? c.danger : tone === 'warn' ? c.accent : c.text;
  return (
    <View style={[styles.banner, { borderColor: color }]} accessibilityRole="alert">
      <Txt variant="body" color={color} style={{ flex: 1 }}>
        {text}
      </Txt>
      {action ? <Button label={action.label} variant="text" onPress={action.onPress} /> : null}
    </View>
  );
}

/** Garment photo on a product-shot background. Shows a placeholder (never crashes) when the file is missing. */
export function GarmentImage({
  photo,
  style,
  fit = 'contain',
  label,
  inset = 0,
}: {
  photo: PhotoRef | null | undefined;
  style?: StyleProp<ViewStyle>;
  fit?: 'contain' | 'cover';
  label?: string;
  /** Fraction of the tile kept empty around the garment (product-shot breathing room), e.g. 0.14. */
  inset?: number;
}) {
  const c = useColors();
  const src = photoSource(photo);
  // Transparent studio cut-outs (and the illustrated samples) get product-shot framing: white space
  // around the garment and a soft contact shadow. Ordinary photos fill the tile as they are.
  const studio = photo?.kind === 'asset' || (photo?.kind === 'file' && photo.path.endsWith('.png'));
  const pad = `${Math.round((studio ? inset : 0) * 100)}%` as const;
  return (
    <View style={[{ backgroundColor: c.photoBg, overflow: 'hidden' }, style]} accessible={!!label} accessibilityLabel={label} accessibilityRole={label ? 'image' : undefined}>
      {src ? (
        <View style={[{ position: 'absolute', top: pad, bottom: pad, left: pad, right: pad }, studio ? styles.studioShadow : null]}>
          <Image source={src} style={StyleSheet.absoluteFill} contentFit={fit} transition={120} />
        </View>
      ) : (
        <View style={styles.missing}>
          <Icon name="hanger" color="#9A9A9A" size={26} />
          <Txt variant="small" color="#6F6F6F" style={{ textAlign: 'center' }}>
            {t('closet.photoMissing')}
          </Txt>
        </View>
      )}
    </View>
  );
}

/** Tile proportion used by catalogue-style product cards (height / width). */
export const TILE_RATIO = 1.5;

/**
 * Catalogue product card: white photo tile, one-line uppercase name with a "+" action on the right,
 * and a quiet second line underneath.
 */
export function ProductCard({
  photo,
  width,
  name,
  sub,
  onPress,
  onPlus,
  plusLabel,
  nameColor,
  badge,
  accessibilityLabel,
}: {
  photo: PhotoRef | null | undefined;
  width: number;
  name: string;
  sub?: string;
  onPress: () => void;
  onPlus?: () => void;
  plusLabel?: string;
  nameColor?: string;
  badge?: ReactNode;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  return (
    <View style={{ width }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? name}>
        <GarmentImage photo={photo} inset={0.14} style={{ width, height: width * TILE_RATIO }} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 10, minHeight: 34 }}>
        <Pressable onPress={onPress} style={{ flex: 1 }} accessible={false}>
          <Txt variant="small" numberOfLines={1} color={nameColor} style={{ fontSize: 12.5 }}>
            {name}
          </Txt>
        </Pressable>
        {onPlus ? (
          <Pressable onPress={onPlus} accessibilityRole="button" accessibilityLabel={plusLabel} hitSlop={10} style={{ paddingStart: space.sm }}>
            <Icon name="plus" color={c.text} size={18} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 }}>
        {badge}
        {sub ? (
          <Txt variant="small" numberOfLines={1} style={{ fontSize: 12.5, flexShrink: 1 }}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

export function SampleTag() {
  const c = useColors();
  return (
    <View style={[styles.sampleTag, { borderColor: c.accent }]}>
      <Txt variant="small" color={c.accent} style={{ fontSize: 10 }}>
        {t('common.sample')}
      </Txt>
    </View>
  );
}

export const styles = StyleSheet.create({
  // iOS draws this shadow from the image's alpha (the view has no background), so it hugs the garment.
  studioShadow: { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 9, shadowOffset: { width: 0, height: 7 } },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm },
  headerSide: { width: 96, flexDirection: 'row', alignItems: 'center' },
  iconBtn: { minWidth: HIT, minHeight: HIT, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: HIT, paddingHorizontal: space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  textButton: { paddingHorizontal: space.sm },
  chip: { minHeight: 40, paddingHorizontal: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 14, height: 14, borderWidth: StyleSheet.hairlineWidth },
  dot: { width: 5, height: 5, borderRadius: 3 },
  numbered: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  input: { borderBottomWidth: 1, paddingVertical: 10, minHeight: HIT },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: HIT, paddingVertical: space.xs },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg },
  banner: { borderWidth: 1, padding: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  sampleTag: { borderWidth: 1, paddingHorizontal: 5, paddingVertical: 1, alignSelf: 'flex-start' },
});
