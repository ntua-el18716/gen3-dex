import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

/**
 * Crisp 24×24 vector Pokédex handheld icon: rounded shell, top-left lens,
 * screen window, and mini D-pad.
 */
export function PokedexIcon({
  size = 18,
  color,
}: {
  size?: number;
  color: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={4.5}
        y={2.5}
        width={15}
        height={19}
        rx={3}
        stroke={color}
        strokeWidth={2}
      />
      {/* Top lens + indicator dot */}
      <Circle cx={8.5} cy={6.25} r={1.6} fill={color} />
      <Circle cx={12.2} cy={5.75} r={0.8} fill={color} />
      <Circle cx={14.6} cy={5.75} r={0.8} fill={color} />
      {/* Screen */}
      <Rect
        x={7.5}
        y={9.5}
        width={9}
        height={6}
        rx={1.2}
        stroke={color}
        strokeWidth={1.6}
      />
      {/* Mini D-pad */}
      <Line
        x1={8.5}
        y1={18.5}
        x2={11.5}
        y2={18.5}
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <Line
        x1={10}
        y1={17}
        x2={10}
        y2={20}
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      {/* Right button */}
      <Circle cx={15.2} cy={18.5} r={1.1} fill={color} />
    </Svg>
  );
}

/** Crisp 24×24 vector Pokémon Egg icon with classic spots. */
export function PokemonEggIcon({
  size = 16,
  color,
}: {
  size?: number;
  color: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5C8 2.5 5 8.5 5 14C5 18.4 8 21.5 12 21.5C16 21.5 19 18.4 19 14C19 8.5 16 2.5 12 2.5Z"
        stroke={color}
        strokeWidth={2}
      />
      <Circle cx={9.5} cy={12} r={1.6} fill={color} />
      <Circle cx={14.5} cy={15.5} r={1.9} fill={color} />
      <Circle cx={13.5} cy={9} r={1.1} fill={color} />
    </Svg>
  );
}

/** Crisp 24×24 vector ♂ / ♀ gender symbols icon (non-human, for Pokémon). */
export function GenderIcon({
  size = 15,
  color,
}: {
  size?: number;
  color: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Male ♂ (top-right) */}
      <Circle cx={15} cy={10} r={3.6} stroke={color} strokeWidth={2} />
      <Line
        x1={17.6}
        y1={7.4}
        x2={21}
        y2={4}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M17.5 4H21V7.5"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Female ♀ (bottom-left) */}
      <Circle cx={8} cy={12} r={3.6} stroke={color} strokeWidth={2} />
      <Line
        x1={8}
        y1={15.6}
        x2={8}
        y2={21}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Line
        x1={5.5}
        y1={18.5}
        x2={10.5}
        y2={18.5}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}
