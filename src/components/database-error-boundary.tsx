import { SymbolView } from "expo-symbols";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { GENERATION } from "@/lib/app-info";

type State = {
  error: Error | null;
  attempt: number;
};

/**
 * Catches database initialization failures (corrupt SQLite copy, low storage,
 * or failed web WASM fetch) and renders a recovery screen instead of crashing.
 */
export class DatabaseErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is displayed in the fallback screen for recovery.
  }

  private handleRetry = () => {
    this.setState((prev) => ({ error: null, attempt: prev.attempt + 1 }));
  };

  render() {
    if (this.state.error) {
      return (
        <DatabaseRecoveryScreen
          message={this.state.error.message || "Unexpected database error."}
          onRetry={this.handleRetry}
        />
      );
    }
    return (
      <View key={this.state.attempt} style={{ flex: 1 }}>
        {this.props.children}
      </View>
    );
  }
}

function DatabaseRecoveryScreen({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <View className="flex-1 items-center justify-center bg-canvas px-6">
      <View className="w-full max-w-[360px] items-center gap-4 rounded-card bg-surface p-6">
        <View className="h-12 w-12 items-center justify-center rounded-full bg-red-500/15">
          <SymbolView
            name={{
              ios: "exclamationmark.triangle.fill",
              android: "warning",
              web: "warning",
            }}
            tintColor="#EF4444"
            size={24}
          />
        </View>
        <View className="items-center gap-1.5">
          <Text className="text-center text-headline font-bold text-ink">
            Database couldn’t load
          </Text>
          <Text className="text-center text-callout text-ink-muted">
            The offline Gen {GENERATION} database failed to initialize. Free up
            a little storage or try loading it again.
          </Text>
        </View>
        <View className="w-full rounded-tile bg-sunken px-3 py-2">
          <Text
            className="text-center font-mono text-caption text-ink-subtle"
            numberOfLines={4}
          >
            {message}
          </Text>
        </View>
        <Pressable
          onPress={onRetry}
          role="button"
          className="h-11 w-full items-center justify-center rounded-tile bg-accent active:opacity-75"
        >
          <Text className="text-body font-semibold text-on-accent">
            Try again
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
