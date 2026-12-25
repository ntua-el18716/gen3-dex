import { SymbolView } from "expo-symbols";
import { Pressable } from "react-native";

import { NEXT_STATUS, type ShadowStatus } from "@/lib/shadow-tracker";
import { useColors } from "@/theme/theme";

const ACTION: Record<ShadowStatus, string> = {
  missing: "not caught",
  snagged: "snagged",
  purified: "purified",
};

/** Steps a Shadow Pokémon through not caught, snagged (✓) and purified (heart). */
export function StatusButton({
  name,
  status,
  onChange,
}: {
  name: string;
  status: ShadowStatus;
  onChange: (next: ShadowStatus) => void;
}) {
  const colors = useColors();
  const next = NEXT_STATUS[status];
  const caught = status !== "missing";
  return (
    <Pressable
      onPress={() => onChange(next)}
      hitSlop={10}
      role="button"
      aria-label={`${name}: ${ACTION[status]}. Mark as ${ACTION[next]}`}
      className={`h-7 w-7 items-center justify-center rounded-full active:opacity-70 ${
        caught ? "bg-accent" : "bg-sunken/70"
      }`}
      style={
        caught ? undefined : { borderWidth: 1.5, borderColor: colors.line }
      }
    >
      {caught && (
        <SymbolView
          name={
            status === "purified"
              ? { ios: "heart.fill", android: "favorite", web: "favorite" }
              : { ios: "checkmark", android: "check", web: "check" }
          }
          tintColor={colors["on-accent"]}
          size={15}
        />
      )}
    </Pressable>
  );
}
