import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform, Share } from "react-native";
import { APP_NAME, APP_SLUG } from "@/lib/app-info";

/** Default dated filename for exported backup JSON files. */
export function backupFilename(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${APP_SLUG}-backup-${y}-${m}-${d}.json`;
}

/** Copies backup JSON to the system clipboard. */
export async function copyBackupText(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Exports backup JSON as a `.json` file: triggers a browser download on web,
 * or writes a cached `.json` file and opens the native share/save sheet on
 * iOS & Android (falling back to plain-text `Share.share` if unavailable).
 */
export async function exportBackupFile(
  json: string,
  filename = backupFilename(),
): Promise<"downloaded" | "shared" | "text" | "cancelled"> {
  if (Platform.OS === "web") {
    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return "downloaded";
    } catch {
      return "cancelled";
    }
  }

  try {
    if (await Sharing.isAvailableAsync()) {
      const file = new File(Paths.cache, filename);
      if (file.exists) file.delete();
      file.create();
      await file.write(json);
      await Sharing.shareAsync(file.uri, {
        mimeType: "application/json",
        dialogTitle: `Save ${APP_NAME} backup`,
        UTI: "public.json",
      });
      return "shared";
    }
  } catch {
    // Fall back to system text share if file export fails.
  }

  try {
    await Share.share({ title: filename, message: json });
    return "text";
  } catch {
    return "cancelled";
  }
}

/** Opens the system file picker and reads a chosen `.json` backup file. */
export async function pickBackupFile(): Promise<{
  name: string;
  text: string;
} | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "text/plain", "*/*"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (Platform.OS === "web") {
    const text = asset.file
      ? await asset.file.text()
      : await (await fetch(asset.uri)).text();
    return { name: asset.name, text };
  }
  const file = new File(asset.uri);
  const text = await file.text();
  return { name: asset.name, text };
}
