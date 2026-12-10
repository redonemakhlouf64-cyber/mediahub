import type { ComponentType } from "react";

/**
 * Tool UI registry — maps tool ids to their real workspace components.
 *
 * Each area module owns its own directory and exports one record; this file
 * only composes them so builders never edit shared files.
 */
import { TOOL_UI_MEDIA } from "./media";
import { TOOL_UI_IMAGE } from "./image";
import { TOOL_UI_AV } from "./av";
import { TOOL_UI_TEXT } from "./text";
import { TOOL_UI_PDF } from "./pdf";

export const TOOL_UI: Record<string, ComponentType> = {
  ...TOOL_UI_MEDIA,
  ...TOOL_UI_IMAGE,
  ...TOOL_UI_AV,
  ...TOOL_UI_TEXT,
  ...TOOL_UI_PDF,
};
