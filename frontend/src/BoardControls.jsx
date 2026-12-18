import React from "react";
import { visibleInk } from "./theme.js";

const inks = [
  ["Charcoal", "#282835"],
  ["Violet", "#7849ed"],
  ["Blue", "#3981ef"],
  ["Green", "#29b581"],
  ["Yellow", "#ffbf35"],
  ["Orange", "#fb7251"],
  ["Pink", "#ed659a"],
];
const papers = [
  ["White", "#ffffff"],
  ["Cream", "#ffea93"],
  ["Rose", "#fbc8dc"],
  ["Mint", "#bfead9"],
  ["Sky", "#c3dfff"],
  ["Lavender", "#dacbff"],
  ["Grey", "#e5e7eb"],
];

export function ColourChoices({ label, value, onChange, dark, disabled }) {
  const stroke = label === "Stroke colour";
  return (
    <>
      {!stroke && <span>{label}</span>}
      <div className="ink-colours" role="group" aria-label={label}>
        {(stroke ? inks : papers).map(([name, colour]) => (
          <button
            key={colour}
            type="button"
            title={name}
            disabled={disabled}
            aria-label={name}
            aria-pressed={colour === value}
            className={"swatch " + (colour === value ? "picked" : "")}
            style={{ "--color": visibleInk(colour, dark) }}
            onClick={() => onChange(colour)}
          />
        ))}
      </div>
    </>
  );
}

export function Logo({ full = false }) {
  // Frame the original square artwork as a wordmark or a compact menu icon.
  return (
    <svg
      className="drawn-logo"
      width={full ? 150 : 27}
      height={full ? 48 : 28}
      role="img"
      aria-label="Drawn"
      viewBox={full ? "331 800 1386 448" : "330 800 338 448"}
    >
      <image href="/drawn.png" width="2048" height="2048" />
    </svg>
  );
}
