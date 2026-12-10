import * as Clipboard from "expo-clipboard";
import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
} from "react-native";

import { Card, MONO } from "@/components/ui";
import { useColors } from "@/theme/theme";

/** Selectable text with 1-tap Copy and Share buttons (used for teams and backups). */
export function TextExport({
  title,
  text,
  note,
}: {
  title: string;
  text: string;
  note: string;
}) {
  const colors = useColors();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canShare =
    Platform.OS !== "web" ||
    (typeof navigator !== "undefined" && "share" in navigator);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fall back silently; text below remains selectable.
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({ message: text });
    } catch {
      // Dismissing the native share sheet or web AbortError can reject.
    }
  };

  return (
    <ScrollView contentContainerClassName="gap-4 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title }} />
      <Text className="px-1 text-callout text-ink-muted">{note}</Text>
      <View className="flex-row gap-2.5">
        <Pressable
          onPress={() => void handleCopy()}
          role="button"
          style={{ flex: 1, flexBasis: 0 }}
          className="h-12 flex-row items-center justify-center gap-2 rounded-tile bg-accent active:opacity-60"
        >
          <SymbolView
            name={{
              ios: copied ? "checkmark" : "doc.on.doc",
              android: copied ? "check" : "content_copy",
              web: copied ? "check" : "content_copy",
            }}
            tintColor={colors["on-accent"]}
            size={19}
          />
          <Text className="text-body font-semibold text-on-accent">
            {copied ? "Copied" : "Copy"}
          </Text>
        </Pressable>
        {canShare && (
          <Pressable
            onPress={() => void handleShare()}
            role="button"
            style={{ flex: 1, flexBasis: 0 }}
            className="h-12 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-60"
          >
            <SymbolView
              name={{
                ios: "square.and.arrow.up",
                android: "share",
                web: "share",
              }}
              tintColor={colors.ink}
              size={19}
            />
            <Text className="text-body font-semibold text-ink">Share</Text>
          </Pressable>
        )}
      </View>
      <Card className="p-4">
        <Text selectable className="text-callout text-ink" style={MONO}>
          {text}
        </Text>
      </Card>
    </ScrollView>
  );
}
