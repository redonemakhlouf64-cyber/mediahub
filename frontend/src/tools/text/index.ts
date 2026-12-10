import type { ComponentType } from "react";
import { TextStudio } from "./TextStudio";
import { AiWrite } from "./AiWrite";

/**
 * Text/typography studio and rule-based writing assistant.
 *
 * Both workspaces are real, in-browser implementations:
 *  - text-studio: 80+ original data presets, a time-based animation state
 *    machine with timeline scrubbing, CSS copy-out and canvas PNG export of
 *    the current frame.
 *  - ai-write: deterministic offline generators (no network, no model).
 */
export const TOOL_UI_TEXT: Record<string, ComponentType> = {
  "text-studio": TextStudio,
  "ai-write": AiWrite,
};
