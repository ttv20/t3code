import type { ContextMenuItem } from "@t3tools/contracts/ipc";

import type * as Electron from "electron";

import { EDIT_CONTEXT_MENU_CHANNEL } from "../ipc/channels.ts";

export type EditMenuEntry =
  | { type: "separator" }
  | { label: string; enabled: false }
  | { label: string; enabled?: boolean; click: () => void }
  | { label: string; enabled: boolean; role: "cut" | "copy" | "paste" | "selectAll" };

// Windows native menus follow the OS direction. Only the main app frame can opt into
// drawing its own menu. The renderer gets labels and one-use IDs, never edit commands.
export function installRendererEditMenu(contents: Electron.WebContents) {
  let port: Electron.MessagePortMain | undefined;
  let request = 0;
  const actions = new Map<string, () => void>();
  contents.ipc.on(EDIT_CONTEXT_MENU_CHANNEL, (event) => {
    const channel = event.ports[0];
    if (!channel || event.senderFrame !== contents.mainFrame) return;
    port?.close();
    port = channel;
    actions.clear();
    channel.on("close", () => {
      if (port !== channel) return;
      port = undefined;
      actions.clear();
    });
    channel.on("message", ({ data }) => {
      if (channel !== port || data?.request !== request) return;
      const invoke = actions.get(data.selected);
      actions.clear();
      if (
        invoke &&
        !contents.isDestroyed() &&
        contents.isFocused() &&
        contents.focusedFrame === contents.mainFrame
      ) {
        invoke();
      }
    });
    channel.start();
  });

  return (params: Electron.ContextMenuParams, entries: readonly EditMenuEntry[]) => {
    actions.clear();
    if (!port || params.frame !== contents.mainFrame) return false;
    const items: ContextMenuItem[] = [];
    let separatorBefore = false;
    for (const entry of entries) {
      if ("type" in entry) {
        separatorBefore = true;
        continue;
      }
      const id = String(items.length);
      const disabled = entry.enabled === false;
      items.push({ id, label: entry.label, disabled, separatorBefore });
      separatorBefore = false;
      if (entry.enabled !== false) {
        actions.set(id, "click" in entry ? entry.click : () => contents[entry.role]());
      }
    }
    const zoom = contents.getZoomFactor();
    port.postMessage({
      request: ++request,
      items,
      position: { x: params.x / zoom, y: params.y / zoom },
      source: params.menuSourceType === "keyboard" ? "keyboard" : "mouse",
    });
    return true;
  };
}
