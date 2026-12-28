import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { colors } from '../theme';

/** Terminal window: pastel sky, clouds and a control tower. Sits behind every screen. */
export const Backdrop = memo(function Backdrop() {
  return (
    <View style={[StyleSheet.absoluteFill, styles.quiet]}>
      <Svg width="100%" height="100%" viewBox="0 0 360 720" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.skyTop} />
            <Stop offset="1" stopColor={colors.skyBottom} />
          </LinearGradient>
        </Defs>
        <Rect x={-400} width={1160} height={720} fill="url(#sky)" />
        <Circle cx={300} cy={90} r={34} fill="#FFE28A" />
        <G fill="#FFFFFF" opacity={0.85}>
          <Ellipse cx={70} cy={120} rx={46} ry={16} />
          <Ellipse cx={92} cy={108} rx={26} ry={18} />
          <Ellipse cx={250} cy={210} rx={54} ry={15} />
          <Ellipse cx={230} cy={198} rx={24} ry={16} />
          <Ellipse cx={40} cy={330} rx={40} ry={12} />
        </G>
        <G opacity={0.55}>
          <Path d="M-400 640h1160v80H-400Z" fill="#CDB9F0" />
          <Path d="M20 640v-46h90l14-18h60l14 18h142v46Z" fill="#B79FE8" />
          <Path d="M276 640v-120h22v120ZM264 520l6-28h34l6 28Z" fill="#9C82D9" />
          <Path d="M36 606h60v10H36ZM130 588h48v12h-48ZM210 606h50v10h-50Z" fill="#E9DDFF" />
          <Path d="M-400 676h1160" stroke="#E9DDFF" strokeWidth={5} strokeDasharray="30 22" />
        </G>
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ quiet: { pointerEvents: 'none' } });
