import { useEffect, type ComponentProps, type ReactNode } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/** Fast, crisp spring with minimal bounce — for tabs, pills, and press feedback. */
export const SPRING_SNAPPY = {
  damping: 24,
  stiffness: 360,
  mass: 0.7,
} as const;

/** Slightly livelier spring — for modal cards and Shiny sprite pops. */
export const SPRING_GENTLE = {
  damping: 20,
  stiffness: 280,
  mass: 0.75,
} as const;

/**
 * Drop-in Pressable with a subtle UI-thread spring press-scale. Works inside
 * `<Link asChild>` because all Pressable props (including `onPress`) pass
 * straight through to the inner Pressable, while NativeWind `className` stays
 * on the Pressable itself.
 */
export function ScalePressable({
  scaleTo = 0.975,
  containerStyle,
  onPressIn,
  onPressOut,
  ...rest
}: ComponentProps<typeof Pressable> & {
  /** Scale while pressed (defaults to a subtle 0.975). */
  scaleTo?: number;
  /** Optional style on the animated wrapper (e.g. `flex: 1` or fixed `width`). */
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={[containerStyle, animated]}>
      <Pressable
        {...rest}
        onPressIn={(e) => {
          scale.set(withSpring(scaleTo, SPRING_SNAPPY));
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.set(withSpring(1, SPRING_SNAPPY));
          onPressOut?.(e);
        }}
      />
    </Animated.View>
  );
}

/**
 * Smooth entrance wrapper for modal dialog sheets: pairs a crisp opacity fade
 * with a gentle spring rise & scale on mount.
 */
export function ModalCardMotion({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withSpring(1, SPRING_GENTLE));
  }, [progress]);

  const animated = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: Math.min(1, p * 1.4),
      transform: [{ translateY: (1 - p) * 14 }, { scale: 0.95 + p * 0.05 }],
    };
  });

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/**
 * Smoothly reveals expanded accordion content (e.g. Move details, League team).
 */
export function ExpandReveal({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(1, { duration: 180 }));
  }, [progress]);

  const animated = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * -6 }],
    };
  });

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
