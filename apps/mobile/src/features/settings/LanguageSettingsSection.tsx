import { useAtomCommand } from "../../state/use-atom-command";
import { useAtomValue } from "@effect/atom-react";
import { INTERFACE_DIRECTIONS, INTERFACE_LANGUAGES } from "@t3tools/client-runtime/i18n";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { View } from "react-native";
import { useUiLanguage } from "../../i18n";

import { ListChoiceRow as SettingsChoiceRow } from "../../components/ui/ListChoiceRow";
import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { SettingsSection } from "./components/SettingsSection";

export function LanguageSettingsSection() {
  const { t: uiT } = useUiLanguage();
  const result = useAtomValue(mobilePreferencesAtom);
  const update = useAtomCommand(saveMobilePreferences);
  const preferences = AsyncResult.isSuccess(result) ? result.value : null;

  return (
    <View className="gap-6">
      <SettingsSection title={uiT("Interface language")}>
        {INTERFACE_LANGUAGES.map((option, index) => (
          <SettingsChoiceRow
            key={option.value}
            label={uiT(option.label)}
            disabled={!AsyncResult.isSuccess(result) || result.waiting}
            separated={index > 0}
            selected={(preferences?.interfaceLanguage ?? "system") === option.value}
            onPress={() => update({ interfaceLanguage: option.value })}
          />
        ))}
      </SettingsSection>
      <SettingsSection
        title={uiT("Interface direction")}
        footer={uiT(
          "Automatic follows the interface language. Code and terminals stay left to right.",
        )}
      >
        {INTERFACE_DIRECTIONS.map((option, index) => (
          <SettingsChoiceRow
            key={option.value}
            label={uiT(option.label)}
            disabled={!AsyncResult.isSuccess(result) || result.waiting}
            separated={index > 0}
            selected={(preferences?.interfaceDirection ?? "auto") === option.value}
            onPress={() => update({ interfaceDirection: option.value })}
          />
        ))}
      </SettingsSection>
    </View>
  );
}
