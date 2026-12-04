/**
 * Hairline icon set (1.2px strokes, square caps) drawn for Sara Closet.
 */
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

export type IconName =
  | 'home'
  | 'search'
  | 'plus'
  | 'close'
  | 'camera'
  | 'image'
  | 'hanger'
  | 'bookmark'
  | 'bookmarkFilled'
  | 'lock'
  | 'unlock'
  | 'swap'
  | 'check'
  | 'barcode'
  | 'trash'
  | 'pencil'
  | 'info'
  | 'share'
  | 'crop'
  | 'cutout'
  | 'chevron'
  | 'back'
  | 'sliders'
  | 'refresh'
  | 'sparkle';

export function Icon({ name, size = 24, color, strokeWidth = 1.2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'square' as const, strokeLinejoin: 'miter' as const };
  const content = (() => {
    switch (name) {
      case 'home':
        return <Path d="M3 20 V11 Q12 3 21 11 V20" {...p} />;
      case 'search':
        return (
          <>
            <Circle cx="10.5" cy="10.5" r="6.5" {...p} />
            <Line x1="15.5" y1="15.5" x2="21" y2="21" {...p} />
          </>
        );
      case 'plus':
        return (
          <>
            <Line x1="12" y1="3" x2="12" y2="21" {...p} />
            <Line x1="3" y1="12" x2="21" y2="12" {...p} />
          </>
        );
      case 'close':
        return (
          <>
            <Line x1="4" y1="4" x2="20" y2="20" {...p} />
            <Line x1="20" y1="4" x2="4" y2="20" {...p} />
          </>
        );
      case 'camera':
        return (
          <>
            <Path d="M3 7.5 H7.5 L9 5 H15 L16.5 7.5 H21 V19 H3 Z" {...p} />
            <Circle cx="12" cy="13" r="3.8" {...p} />
          </>
        );
      case 'image':
        return (
          <>
            <Rect x="3" y="4.5" width="18" height="15" {...p} />
            <Polyline points="3,16 9,11 13,14.5 16,12 21,16" {...p} />
            <Circle cx="15.5" cy="8.5" r="1.3" {...p} />
          </>
        );
      case 'hanger':
        return <Path d="M12 7.5 C12 5 15 5 14.6 7 C14.4 8 12 8.6 12 10 L21 17 V18.5 H3 V17 L12 10" {...p} />;
      case 'bookmark':
        return <Path d="M6 3 H18 V21 L12 16.5 L6 21 Z" {...p} />;
      case 'bookmarkFilled':
        return <Path d="M6 3 H18 V21 L12 16.5 L6 21 Z" {...p} fill={color} />;
      case 'lock':
        return (
          <>
            <Rect x="5" y="10.5" width="14" height="10" {...p} />
            <Path d="M8 10.5 V7.5 A4 4 0 0 1 16 7.5 V10.5" {...p} />
          </>
        );
      case 'unlock':
        return (
          <>
            <Rect x="5" y="10.5" width="14" height="10" {...p} />
            <Path d="M8 10.5 V7.5 A4 4 0 0 1 15.6 5.8" {...p} />
          </>
        );
      case 'swap':
        return (
          <>
            <Polyline points="16,3 20,7 16,11" {...p} />
            <Line x1="4" y1="7" x2="20" y2="7" {...p} />
            <Polyline points="8,13 4,17 8,21" {...p} />
            <Line x1="20" y1="17" x2="4" y2="17" {...p} />
          </>
        );
      case 'check':
        return <Polyline points="4,12.5 9.5,18 20,6" {...p} />;
      case 'barcode':
        return (
          <>
            <Polyline points="3,7 3,3 7,3" {...p} />
            <Polyline points="17,3 21,3 21,7" {...p} />
            <Polyline points="21,17 21,21 17,21" {...p} />
            <Polyline points="7,21 3,21 3,17" {...p} />
            <Line x1="7.5" y1="7" x2="7.5" y2="17" {...p} />
            <Line x1="10.5" y1="7" x2="10.5" y2="17" {...p} />
            <Line x1="12.5" y1="7" x2="12.5" y2="17" {...p} />
            <Line x1="16.5" y1="7" x2="16.5" y2="17" {...p} />
          </>
        );
      case 'pencil':
        return <Path d="M4 20 L4.8 16.2 L16.5 4.5 L19.5 7.5 L7.8 19.2 Z M14.5 6.5 L17.5 9.5" {...p} />;
      case 'info':
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...p} />
            <Line x1="12" y1="10.5" x2="12" y2="16.5" {...p} />
            <Line x1="12" y1="7" x2="12" y2="8.2" {...p} />
          </>
        );
      case 'trash':
        return (
          <>
            <Line x1="3.5" y1="6" x2="20.5" y2="6" {...p} />
            <Path d="M9 6 V3.5 H15 V6 M5.5 6 L6.5 21 H17.5 L18.5 6" {...p} />
          </>
        );
      case 'share':
        return (
          <>
            <Polyline points="8,7 12,3 16,7" {...p} />
            <Line x1="12" y1="3" x2="12" y2="15" {...p} />
            <Polyline points="5,11 5,21 19,21 19,11" {...p} />
          </>
        );
      case 'crop':
        return (
          <>
            <Polyline points="6,2 6,18 22,18" {...p} />
            <Polyline points="2,6 18,6 18,22" {...p} />
          </>
        );
      case 'cutout':
        return (
          <>
            <Path d="M8 3 L4 6 L6 9.5 L7.5 8.5 V21 H16.5 V8.5 L18 9.5 L20 6 L16 3 Q12 6 8 3 Z" {...p} strokeDasharray="2 2" />
          </>
        );
      case 'chevron':
        return <Polyline points="9,5 16,12 9,19" {...p} />;
      case 'back':
        return <Polyline points="15,5 8,12 15,19" {...p} />;
      case 'sliders':
        return (
          <>
            <Line x1="3" y1="7" x2="21" y2="7" {...p} />
            <Line x1="3" y1="17" x2="21" y2="17" {...p} />
            <Rect x="7" y="5" width="3" height="4" {...p} fill={color} />
            <Rect x="14" y="15" width="3" height="4" {...p} fill={color} />
          </>
        );
      case 'refresh':
        return (
          <>
            <Path d="M19.5 12 A7.5 7.5 0 1 1 16.8 6.2" {...p} />
            <Polyline points="17,2.5 17,6.5 13,6.5" {...p} />
          </>
        );
      case 'sparkle':
        return <Path d="M12 3 L13.6 10.4 L21 12 L13.6 13.6 L12 21 L10.4 13.6 L3 12 L10.4 10.4 Z" {...p} />;
    }
  })();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {content}
    </Svg>
  );
}
