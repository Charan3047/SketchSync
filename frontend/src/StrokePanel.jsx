import React, { useRef } from "react";
import { visibleInk } from "./theme.js";

// Keep the preview local during a drag. Send just the finished change so
// a single Undo restores the original style, even on long selections.
function Slider({ name, field, min, max, step = 1, value, preview, apply }) {
  const active = useRef(null);
  function finish(e, cancelled = false) {
    if (active.current !== e.pointerId) return;
    active.current = null;
    preview(null);
    if (!cancelled) apply({ [field]: e.currentTarget.valueAsNumber });
  }
  return (
    <input
      type="range"
      className="brush-range"
      aria-label={name}
      min={min}
      max={max}
      step={step}
      value={value}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onChange={(e) => {
        const next = { [field]: e.currentTarget.valueAsNumber };
        if (active.current === null) apply(next);
        else preview(next);
      }}
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
    />
  );
}

export default function StrokePanel({
  selected,
  tool,
  config,
  style,
  dark,
  preview,
  apply,
  settings,
}) {
  const kind = selected?.type || tool;
  const marker = kind === "highlighter";
  const showWidth = !["note", "text", "art", "image"].includes(kind);
  const shape = ["rectangle", "ellipse"].includes(kind);
  const fill = selected ? selected.fill : config.fill && config.fillColor;
  const { width, opacity, color } = style;
  const max = useRef(marker || width > 64 ? 128 : 64).current;
  const presets = marker ? [4, 8, 16, 24, 40, 64] : [1, 2, 4, 8, 16, 32];
  return (
    <>
      {showWidth && (
        <>
          <div
            className="brush-preview"
            aria-hidden="true"
            style={{ height: max + 8 }}
          >
            <i
              style={{
                height: width,
                background: visibleInk(color, dark),
                opacity,
              }}
            />
          </div>
          <label>
            {selected
              ? "Selected stroke"
              : marker
                ? "Highlighter width"
                : "Stroke width"}
            <b>{width} px</b>
          </label>
          <div className="brush-options">
            {presets.map((n) => (
              <button
                key={n}
                type="button"
                title={n + " px"}
                aria-label={n + " px"}
                aria-pressed={width === n}
                onClick={() => apply({ width: n })}
              >
                {n}
              </button>
            ))}
          </div>
          <Slider
            name="Stroke width"
            field="width"
            min={1}
            max={max}
            value={width}
            preview={preview}
            apply={apply}
          />
        </>
      )}
      <label>
        Opacity<b>{Math.round(opacity * 100)}%</b>
      </label>
      <Slider
        name="Opacity"
        field="opacity"
        min={0.01}
        max={1}
        step={0.01}
        value={opacity}
        preview={preview}
        apply={apply}
      />
      {showWidth && !selected && (
        <p className="mt-1">
          Applies to new strokes. Use Select (V) to change an existing one.
        </p>
      )}
      {kind === "pen" && (
        <label>
          Pen pressure
          <input
            type="checkbox"
            checked={selected ? !!selected.pressure : config.pressure}
            onChange={(e) =>
              selected
                ? apply({ pressure: e.target.checked })
                : settings({ pressure: e.target.checked })
            }
          />
        </label>
      )}
      {kind === "pen" && (selected ? selected.pressure : config.pressure) && (
        <p className="mt-0">
          Stylus pressure varies the width. Turn it off for a uniform line.
        </p>
      )}
      {shape && (
        <label>
          Fill shapes
          <input
            type="checkbox"
            checked={!!fill}
            onChange={(e) =>
              selected
                ? apply({ fill: e.target.checked ? config.fillColor : null })
                : settings({ fill: e.target.checked })
            }
          />
        </label>
      )}
      {(shape || (kind === "note" && selected)) && (
        <label>
          Fill colour
          <input
            type="color"
            value={fill || config.fillColor}
            onChange={(e) =>
              selected
                ? apply({ fill: e.target.value })
                : settings({ fill: true, fillColor: e.target.value })
            }
          />
        </label>
      )}
    </>
  );
}
