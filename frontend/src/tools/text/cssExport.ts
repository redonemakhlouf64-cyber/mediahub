/**
 * CSS export for static rendering of a preset.
 *
 * The generated stylesheet mirrors the same preset data used by the DOM
 * preview and the canvas renderer: font metrics, gradient text, stroke,
 * shadow and the background pill. Gradient text and a background plate cannot
 * share one element (background-clip: text clips the whole background), so
 * the pill is emitted as a wrapper rule — a real, working structure.
 */

import type { TextPreset } from "./types";
import { gradientCss } from "./animation";

function round(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

function gradientTextLines(preset: TextPreset, indent: string): string[] {
  if (!preset.gradient) return [];
  return [
    `${indent}background-image: ${gradientCss(preset.gradient)};`,
    `${indent}-webkit-background-clip: text;`,
    `${indent}background-clip: text;`,
    `${indent}-webkit-text-fill-color: transparent;`,
  ];
}

/**
 * Render a preset as a standalone CSS snippet (two rules when a background
 * plate is present). Pure — unit tested.
 */
export function toCss(preset: TextPreset, className = "kaleido-text"): string {
  const i = "  ";
  const textRules: string[] = [
    `${i}font-family: ${preset.fontFamily};`,
    `${i}font-weight: ${preset.fontWeight};`,
    `${i}font-style: ${preset.fontStyle};`,
    `${i}font-size: ${preset.fontSize}px;`,
    `${i}line-height: ${round(preset.lineHeight)};`,
    `${i}letter-spacing: ${preset.letterSpacing}em;`,
    `${i}text-align: ${preset.textAlign};`,
  ];
  if (preset.uppercase) textRules.push(`${i}text-transform: uppercase;`);
  if (preset.gradient) {
    textRules.push(...gradientTextLines(preset, i));
  } else {
    textRules.push(`${i}color: ${preset.color};`);
  }
  if (preset.strokeWidth > 0) {
    textRules.push(
      `${i}paint-order: stroke fill;`,
      `${i}-webkit-text-stroke: ${preset.strokeWidth}px ${preset.strokeColor};`,
    );
  }
  if (preset.shadow) {
    const s = preset.shadow;
    textRules.push(
      `${i}text-shadow: ${s.offsetX}px ${s.offsetY}px ${s.blur}px ${s.color};`,
    );
  }

  const textRule = `.${className} {\n${textRules.join("\n")}\n}`;

  if (!preset.background) {
    return `/* ${preset.name} — ${preset.description} */\n${textRule}\n`;
  }

  const bg = preset.background;
  const plateRules = [
    `${i}display: inline-block;`,
    `${i}background-color: ${bg.color};`,
    `${i}border-radius: ${bg.radius}px;`,
    `${i}padding: ${bg.paddingY}px ${bg.paddingX}px;`,
  ];
  const plateRule = `.${className}-plate {\n${plateRules.join("\n")}\n}`;

  return [
    `/* ${preset.name} — ${preset.description} */`,
    `/* Background plate + text (gradient text cannot share the plate's background). */`,
    plateRule,
    "",
    `.${className}-plate .${className} {`,
    textRules.join("\n"),
    "}",
    "",
  ].join("\n");
}
