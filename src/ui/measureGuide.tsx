import { Modal, Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

import type { MeasureKey } from '../core/body';
import { t } from '../i18n';
import { useColors } from '../state/app';
import { Button, Txt } from './components';
import { space } from './theme';

/** A simple front-view figure with the tape drawn where this measurement is taken. */
export function MeasureFigure({ k, height = 300 }: { k: MeasureKey; height?: number }) {
  const c = useColors();
  const body = c.textMuted;
  const tape = c.accent;
  const sw = 4;
  const ring = (cy: number, rx: number) => (
    <G>
      {/* Back of the tape (dashed), then the front. */}
      <Path d={`M${100 - rx},${cy} A${rx},7 0 0 1 ${100 + rx},${cy}`} stroke={tape} strokeWidth={2} strokeDasharray="4 4" fill="none" />
      <Path d={`M${100 - rx},${cy} A${rx},7 0 0 0 ${100 + rx},${cy}`} stroke={tape} strokeWidth={sw} fill="none" />
    </G>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number) => (
    <G>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} stroke={tape} strokeWidth={sw - 1} />
      {x1 === x2 ? (
        <>
          <Line x1={x1 - 8} y1={y1} x2={x1 + 8} y2={y1} stroke={tape} strokeWidth={sw - 1} />
          <Line x1={x2 - 8} y1={y2} x2={x2 + 8} y2={y2} stroke={tape} strokeWidth={sw - 1} />
        </>
      ) : (
        <>
          <Circle cx={x1} cy={y1} r={5} fill={tape} />
          <Circle cx={x2} cy={y2} r={5} fill={tape} />
        </>
      )}
    </G>
  );
  return (
    <Svg width={(height * 200) / 420} height={height} viewBox="0 0 200 420">
      {/* Figure */}
      <G opacity={0.55}>
        <Circle cx={100} cy={40} r={24} fill={body} />
        <Rect x={92} y={60} width={16} height={20} fill={body} />
        <Path d="M66,80 L134,80 Q144,82 142,96 L136,150 Q132,175 140,205 L142,232 L58,232 Q58,215 60,205 Q68,175 64,150 L58,96 Q56,82 66,80 Z" fill={body} />
        <Path d="M60,230 L99,230 L95,396 L75,396 Z" fill={body} />
        <Path d="M101,230 L140,230 L125,396 L105,396 Z" fill={body} />
        <Ellipse cx={82} cy={400} rx={14} ry={6} fill={body} />
        <Ellipse cx={118} cy={400} rx={14} ry={6} fill={body} />
      </G>
      {k === 'chestCm' ? ring(112, 44) : null}
      {k === 'waistCm' ? ring(165, 36) : null}
      {k === 'hipsCm' ? ring(212, 43) : null}
      {/* Arms over the tape: it goes under the armpits. */}
      <G opacity={0.55}>
        <Line x1={55} y1={92} x2={40} y2={206} stroke={body} strokeWidth={16} strokeLinecap="round" />
        <Line x1={145} y1={92} x2={160} y2={206} stroke={body} strokeWidth={16} strokeLinecap="round" />
      </G>
      {k === 'heightCm' ? arrow(186, 16, 186, 406) : null}
      {k === 'shoulderCm' ? arrow(54, 84, 146, 84) : null}
      {k === 'inseamCm' ? arrow(100, 234, 100, 404) : null}
      {k === 'weightKg' ? <Rect x={50} y={404} width={100} height={12} fill="none" stroke={tape} strokeWidth={sw} /> : null}
    </Svg>
  );
}

/** Pop-up for a measurement's "?": the drawing and one short line. */
export function MeasureGuide({ k, onClose }: { k: MeasureKey | null; onClose: () => void }) {
  const c = useColors();
  return (
    <Modal visible={!!k} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: space.lg }} accessibilityLabel={t('common.close')}>
        {k ? (
          <Pressable onPress={() => undefined} style={{ backgroundColor: c.bg, borderWidth: 1, borderColor: c.text, padding: space.lg, gap: space.md, alignItems: 'center' }}>
            <Txt variant="labelStrong" accessibilityRole="header">
              {t(`body.${k}` as 'body.heightCm')}
            </Txt>
            <View accessible accessibilityLabel={t(`body.how.${k}` as 'body.how.heightCm')}>
              <MeasureFigure k={k} />
            </View>
            <Txt variant="body" style={{ textAlign: 'center' }}>
              {t(`body.how.${k}` as 'body.how.heightCm')}
            </Txt>
            <Button label={t('common.ok')} variant="primary" onPress={onClose} style={{ alignSelf: 'stretch' }} />
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
