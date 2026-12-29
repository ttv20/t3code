import { createUiMessageResolver } from "@t3tools/client-runtime/i18n";
import { describe, expect, it } from "vite-plus/test";

import { filterSettingsSections } from "./settings-search";

const SECTIONS = [
  { rows: [{ id: "usage", label: "Usage" }] },
  {
    title: "Connections",
    rows: [
      { id: "account", label: "T3 Account" },
      { id: "SettingsEnvironments", label: "Environments" },
    ],
  },
  {
    title: "Interface",
    rows: [
      { id: "SettingsAppearance", label: "Appearance" },
      { id: "SettingsFollowUp", label: "Chat" },
      { id: "SettingsKeyboard", label: "Keyboard" },
      { id: "SettingsVoice", label: "Voice" },
      { id: "SettingsOrganization", label: "General" },
    ],
  },
  { title: "Code", rows: [{ id: "SettingsProjectOverview", label: "Projects" }] },
  {
    title: "Server settings",
    rows: [
      { id: "SettingsProviderAccounts", label: "Provider accounts" },
      { id: "SettingsEnvironmentSourceControl", label: "Source control & issues" },
    ],
  },
];

function visible(query: string, locale: "en" | "he" | "ar" | "fa" = "en") {
  return filterSettingsSections(SECTIONS, query, createUiMessageResolver(locale), locale).map(
    (section) => [section.title ?? null, section.rows.map((row) => row.label)],
  );
}

describe("filterSettingsSections", () => {
  it.each([
    {
      query: "",
      expected: SECTIONS.map((section) => [
        section.title ?? null,
        section.rows.map((row) => row.label),
      ]),
    },
    { query: "appear", expected: [["Interface", ["Appearance"]]] },
    { query: "dark mode", expected: [["Interface", ["Appearance"]]] },
    { query: "vibration", expected: [["Interface", ["Chat"]]] },
    { query: "haptics", expected: [["Interface", ["Chat"]]] },
    { query: "opening threads", expected: [["Interface", ["Chat"]]] },
    { query: "read aloud", expected: [["Interface", ["Voice"]]] },
    { query: "unarchive project", expected: [["Code", ["Projects"]]] },
    { query: "automatic updates", expected: [["Server settings", ["Provider accounts"]]] },
    { query: "status checks", expected: [["Server settings", ["Provider accounts"]]] },
    { query: "compact idle threads", expected: [["Server settings", ["Provider accounts"]]] },
    {
      query: "server settings",
      expected: [["Server settings", ["Provider accounts", "Source control & issues"]]],
    },
    {
      query: "accounts",
      expected: [["Server settings", ["Provider accounts"]]],
    },
    {
      query: "usage",
      expected: [
        [null, ["Usage"]],
        ["Interface", ["Appearance"]],
        ["Server settings", ["Provider accounts"]],
      ],
    },
    { query: "pin", expected: [["Code", ["Projects"]]] },
    { query: "pin project", expected: [["Code", ["Projects"]]] },
    { query: "pinned projects", expected: [["Code", ["Projects"]]] },
    { query: "zzzz", expected: [] },
    { query: "מראה", locale: "he" as const, expected: [["Interface", ["Appearance"]]] },
    {
      query: "ממשק",
      locale: "he" as const,
      expected: [["Interface", ["Appearance", "Chat", "Keyboard", "Voice", "General"]]],
    },
    { query: "גודל הגופן", locale: "he" as const, expected: [["Interface", ["Appearance"]]] },
    { query: "appearance", locale: "he" as const, expected: [["Interface", ["Appearance"]]] },
    { query: "المظهر", locale: "ar" as const, expected: [["Interface", ["Appearance"]]] },
    { query: "ظاهر", locale: "fa" as const, expected: [["Interface", ["Appearance"]]] },
    { query: "עברית", locale: "he" as const, expected: [["Interface", ["General"]]] },
    { query: "עברית", expected: [["Interface", ["General"]]] },
    { query: "Hebrew", expected: [["Interface", ["General"]]] },
    { query: "RTL", expected: [["Interface", ["General"]]] },
    { query: "working", locale: "he" as const, expected: [["Interface", ["General"]]] },
    { query: "العربية", locale: "ar" as const, expected: [["Interface", ["General"]]] },
    { query: "فارسی", locale: "fa" as const, expected: [["Interface", ["General"]]] },
  ])("$query", ({ query, expected, ...options }) => {
    expect(visible(query, "locale" in options ? options.locale : "en")).toEqual(expected);
  });

  it("keeps English search available for rows already translated by the interface", () => {
    const translated = [{ title: "ממשק", rows: [{ id: "SettingsAppearance", label: "מראה" }] }];
    expect(
      filterSettingsSections(translated, "appearance", createUiMessageResolver("he"), "he"),
    ).toEqual(translated);
    expect(
      filterSettingsSections(translated, "interface", createUiMessageResolver("he"), "he"),
    ).toEqual(translated);
    expect(filterSettingsSections(translated, "מראה", createUiMessageResolver("he"), "he")).toEqual(
      translated,
    );
  });
});
