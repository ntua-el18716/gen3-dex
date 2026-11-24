import { View, type ViewStyle } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";

/**
 * Crisp vector Poké Ball icon for caught indicators and tracker controls.
 * `filled` shades the top dome and center dot; otherwise it's a clean outline.
 */
export function PokeballIcon({
  size = 18,
  color,
  filled = false,
}: {
  size?: number;
  color: string;
  filled?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {filled && (
        <>
          <Path
            d="M 2.5 12 A 9.5 9.5 0 0 1 21.5 12 L 15.5 12 A 3.5 3.5 0 0 0 8.5 12 Z"
            fill={color}
          />
          <Circle cx={12} cy={12} r={1.5} fill={color} />
        </>
      )}
      <Circle cx={12} cy={12} r={9.5} stroke={color} strokeWidth={2} />
      <Line x1={2.5} y1={12} x2={8.5} y2={12} stroke={color} strokeWidth={2} />
      <Line
        x1={15.5}
        y1={12}
        x2={21.5}
        y2={12}
        stroke={color}
        strokeWidth={2}
      />
      <Circle cx={12} cy={12} r={3.5} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

/**
 * A faint Poké Ball outline drawn with Views (no SVG library), as a
 * watermark behind sprites. The parts are solid and the whole group is made
 * transparent at once, so overlapping strokes don't come out darker.
 */
export function PokeballMark({
  size,
  style,
  opacity = 0.07,
}: {
  size: number;
  /** Where to put it, usually absolute positioning. */
  style?: ViewStyle;
  opacity?: number;
}) {
  const stroke = Math.round(size * 0.1);
  const button = Math.round(size * 0.36);
  const bar = (size - button) / 2;
  return (
    <View
      pointerEvents="none"
      // Android only fades a group as a whole with this; otherwise each
      // child would get the opacity separately.
      needsOffscreenAlphaCompositing
      style={[{ width: size, height: size, opacity }, style]}
    >
      <View
        className="absolute inset-0 border-ink"
        style={{ borderRadius: size / 2, borderWidth: stroke }}
      />
      {/* The band across the middle, interrupted by the button. */}
      <View
        className="absolute left-0 bg-ink"
        style={{ top: (size - stroke) / 2, width: bar, height: stroke }}
      />
      <View
        className="absolute right-0 bg-ink"
        style={{ top: (size - stroke) / 2, width: bar, height: stroke }}
      />
      <View
        className="absolute border-ink"
        style={{
          left: bar,
          top: bar,
          width: button,
          height: button,
          borderRadius: button / 2,
          borderWidth: stroke,
        }}
      />
    </View>
  );
}
