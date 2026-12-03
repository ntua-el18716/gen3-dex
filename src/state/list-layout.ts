import {
  LIST_LAYOUTS,
  useAppSettings,
  type ListLayout,
} from "@/state/app-settings";

export { LIST_LAYOUTS, type ListLayout };

/** The list layout, shared live across Settings and the Pokédex tab. */
export function useListLayout() {
  const { listLayout: layout, setListLayout: setLayout } = useAppSettings();
  return { layout, setLayout };
}
