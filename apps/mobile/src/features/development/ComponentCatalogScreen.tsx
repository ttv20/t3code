import { useNavigation } from "@react-navigation/native";
import { useRef, useState } from "react";
import { View, type TextInputInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Progress } from "../../components/ui/Progress";
import { Toast } from "../../components/ui/Toast";
import { useUiLanguage } from "../../i18n";
import { NativeAppBarExample } from "./NativeAppBarExample";

import { AppBar } from "../../components/ui/AppBar";
import { AppText, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { Chip } from "../../components/ui/Chip";
import * as Dialog from "../../components/ui/Dialog";
import { FloatingActionButton } from "../../components/ui/FloatingActionButton";
import { IconButton } from "../../components/ui/IconButton";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { ListRow } from "../../components/ui/ListRow";
import { ListSection } from "../../components/ui/ListSection";
import { ListToggleRow } from "../../components/ui/ListToggleRow";
import { Menu } from "../../components/ui/Menu";
import { Notice } from "../../components/ui/Notice";
import { NumberField } from "../../components/ui/NumberField";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { SearchField } from "../../components/ui/SearchField";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Sheet } from "../../components/ui/Sheet";
import { SliderRow } from "../../components/ui/SliderRow";
import { MOBILE_THEME_IDS } from "../../lib/mobileTheme";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";

const CHOICES = [
  { value: "overview", label: "Overview" },
  { value: "activity", label: "Activity" },
];

export function ComponentCatalogScreen() {
  const { t: uiT } = useUiLanguage();

  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const appearance = useAppearancePreferences();
  const [page, setPage] = useState("controls");
  const [tab, setTab] = useState("overview");
  const [enabled, setEnabled] = useState(true);
  const [value, setValue] = useState(3);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [sheet, setSheet] = useState(false);
  const [notice, setNotice] = useState(true);
  const searchRef = useRef<TextInputInstance>(null);
  const announceAction = () => setNotice(true);
  const confirm = () => {
    Dialog.confirm({
      title: uiT("Discard changes?"),
      message: "This example only changes local catalog state.",
      confirmText: uiT("Discard"),
      destructive: true,
      onConfirm: () => setText(""),
    });
  };
  return (
    <View className="flex-1 bg-screen">
      <AppBar title={uiT("UI components")} onBack={() => navigation.goBack()} />
      <ScreenScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-3">
          <AppText className="text-sm text-foreground-muted">{uiT("Theme preview")}</AppText>
          <View className="flex-row flex-wrap gap-2">
            {MOBILE_THEME_IDS.filter(
              (id) => id !== "material-you" || appearance.systemColorsAvailable,
            ).map((id) => (
              <Chip
                key={id}
                label={id}
                selected={appearance.themeId === id}
                onPress={() => appearance.setThemeIdForBothAppearances(id)}
              />
            ))}
          </View>
          <SegmentedControl
            options={[
              { value: "light", label: uiT("Light") },
              { value: "dark", label: uiT("Dark") },
            ]}
            selected={appearance.themeAppearance}
            onSelect={appearance.setThemeMode}
            size="compact"
          />
        </View>
        <SegmentedControl
          options={[
            { value: "controls", label: uiT("Controls") },
            { value: "forms", label: uiT("Forms") },
            { value: "feedback", label: uiT("Feedback") },
          ]}
          selected={page}
          onSelect={setPage}
          size="compact"
        />
        {page === "controls" ? (
          <>
            <View className="gap-3">
              <AppText className="text-lg font-t3-semibold">{uiT("Lists and selection")}</AppText>
              <ListSection separated footer="Input rows of a form">
                <ListInputRow label="Name" value={text} onChangeText={setText} />
                <ListInputRow label="Token" value={text} onChangeText={setText} secret stored />
              </ListSection>
              <ListSection>
                <View className="p-4">
                  <SegmentedControl
                    variant="card"
                    options={CHOICES}
                    selected={tab}
                    onSelect={setTab}
                    size="compact"
                    role="tab"
                  />
                </View>
                <ListRow
                  icon="folder"
                  label={uiT("Projects")}
                  detail="4"
                  onPress={() => setSheet(true)}
                />
                <ListToggleRow
                  icon="bell.badge"
                  label={uiT("Notifications")}
                  description={uiT("Updates from your active threads")}
                  value={enabled}
                  onValueChange={setEnabled}
                />
                <ListChoiceRow label={uiT("Selected option")} selected onPress={announceAction} />
                <ListActionRow
                  icon="trash"
                  label={uiT("Discard changes")}
                  tone="danger"
                  onPress={confirm}
                />
              </ListSection>
              <SegmentedControl
                options={CHOICES}
                selected={tab}
                onSelect={setTab}
                size="compact"
                role="tab"
              />
              <View className="flex-row flex-wrap gap-2">
                <Chip
                  label={uiT("Selected filter")}
                  selected={enabled}
                  onPress={() => setEnabled(!enabled)}
                />
                <Chip label={uiT("Label")} size="small" />
                <Chip label={uiT("Disabled")} disabled onPress={announceAction} />
              </View>
            </View>
            <View className="gap-3">
              <NativeAppBarExample />
              <AppText className="text-lg font-t3-semibold">{uiT("Buttons")}</AppText>
              <View className="flex-row flex-wrap gap-2">
                <Button label={uiT("Primary")} tone="primary" onPress={announceAction} />
                <Button label={uiT("Secondary")} onPress={announceAction} />
                <Button label={uiT("Contrast")} tone="contrast" onPress={announceAction} />
              </View>
              <View className="flex-row flex-wrap gap-2">
                <Button label={uiT("Disabled")} disabled onPress={announceAction} />
                <Button label={uiT("Loading")} loading onPress={announceAction} />
                <IconButton
                  accessibilityLabel={uiT("Open example sheet")}
                  icon="plus"
                  variant="tonal"
                  onPress={() => setSheet(true)}
                />
              </View>
            </View>
          </>
        ) : null}
        {page === "forms" ? (
          <View className="gap-3">
            <AppText className="text-lg font-t3-semibold">{uiT("Forms")}</AppText>
            <AppTextInput
              accessibilityLabel={uiT("Example name")}
              placeholder={uiT("Name")}
              value={text}
              onChangeText={setText}
            />
            <View className="flex-row">
              <SearchField
                inputRef={searchRef}
                accessibilityLabel={uiT("Search examples")}
                clearAccessibilityLabel={uiT("Clear examples search")}
                placeholder={uiT("Search examples")}
                value={search}
                onChangeText={setSearch}
                autoFocus={false}
              />
            </View>
            <View className="flex-row items-center justify-between">
              <AppText>{uiT("Count")}</AppText>
              <NumberField
                label={uiT("Example count")}
                min={1}
                max={10}
                value={value}
                onValueChange={setValue}
              />
            </View>
            <ListSection>
              <SliderRow
                icon="textformat.size"
                label={uiT("Example slider")}
                valueLabel={String(value)}
                min={1}
                max={10}
                step={1}
                value={value}
                onChange={setValue}
              />
            </ListSection>
          </View>
        ) : null}
        {page === "feedback" ? (
          <View className="gap-3">
            <AppText className="text-lg font-t3-semibold">
              {uiT("Feedback and presentation")}
            </AppText>
            <Notice message="This action could not finish. Try again." tone="danger" />
            <Button label={uiT("Show notice")} onPress={announceAction} />
            <View className="flex-row flex-wrap gap-2">
              <Button label={uiT("Sheet")} onPress={() => setSheet(true)} />
              <Button label={uiT("Dialog")} onPress={confirm} />
              <Button
                label={uiT("Alert")}
                onPress={() =>
                  Dialog.alert(uiT("Example alert"), uiT("Choose an action."), [
                    {
                      text: "More info",
                      onPress: () =>
                        Dialog.alert(uiT("More information"), uiT("This second alert stays open.")),
                    },
                    { text: "Cancel", style: "cancel" },
                    { text: "Continue", onPress: announceAction },
                  ])
                }
              />
              <Button
                label={uiT("Prompt")}
                onPress={() =>
                  Dialog.prompt({
                    title: uiT("Rename example"),
                    initialValue: text,
                    confirmText: "Rename",
                    onConfirm: setText,
                  })
                }
              />
              <Menu
                title={uiT("Example menu")}
                actions={[
                  { id: "copy", title: uiT("Copy"), image: "doc.on.doc" },
                  { id: "discard", title: uiT("Discard"), attributes: { destructive: true } },
                ]}
                onPressAction={({ nativeEvent }) =>
                  nativeEvent.event === "discard" ? confirm() : announceAction()
                }
              >
                <Chip label={uiT("Menu")} trailingIcon="chevron.down" />
              </Menu>
            </View>
            <Progress value={0.6} label={uiT("Example upload")} />
            <Progress label={uiT("Connecting")} />
            <View className="items-start">
              <FloatingActionButton
                label={uiT("New thread")}
                icon="plus"
                variant="extended"
                tone="primary"
                onPress={() => setSheet(true)}
              />
            </View>
          </View>
        ) : null}
      </ScreenScrollView>
      {page === "feedback" && notice ? (
        <View
          collapsable={false}
          className="absolute inset-x-3 z-[100]"
          style={{ bottom: insets.bottom + 12 }}
          pointerEvents="box-none"
        >
          <Toast
            message="Changes are ready to review."
            tone="success"
            dismissMode="swipe"
            action={{
              label: uiT("Undo"),
              onPress: () => {
                setNotice(false);
                setText("Restored example");
              },
            }}
            onDismiss={() => setNotice(false)}
          />
        </View>
      ) : null}
      {sheet ? (
        <Sheet title={uiT("Example sheet")} onClose={() => setSheet(false)}>
          <ScreenScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerClassName="p-4"
          >
            <ListSection>
              <ListChoiceRow
                label={uiT("Overview")}
                selected={tab === "overview"}
                onPress={() => setTab("overview")}
              />
              <ListChoiceRow
                label={uiT("Activity")}
                selected={tab === "activity"}
                onPress={() => setTab("activity")}
              />
            </ListSection>
          </ScreenScrollView>
        </Sheet>
      ) : null}
    </View>
  );
}
