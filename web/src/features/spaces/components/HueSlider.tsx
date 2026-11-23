import {
  SUBSPACE_COLOR_L,
  SUBSPACE_COLOR_S,
  SPACE_COLOR_PRESETS,
  subSpaceHslToCss,
  type SubSpaceHsl,
} from "../../../lib/subSpaceColor";
import "./HueSlider.css";

interface HueSliderProps {
  value: SubSpaceHsl | null;
  onChange: (value: SubSpaceHsl | null) => void;
}

// Generated at fixed S/L so the hue track always reads clearly regardless of
// the currently selected saturation/lightness.
const HUE_TRACK_GRADIENT = `linear-gradient(to right, ${Array.from({ length: 7 }, (_, i) =>
  subSpaceHslToCss({ h: i * 60, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L }),
).join(", ")})`;

const DEFAULT_VALUE: SubSpaceHsl = { h: 0, s: SUBSPACE_COLOR_S, l: SUBSPACE_COLOR_L };

export function HueSlider({ value, onChange }: HueSliderProps) {
  const current = value ?? DEFAULT_VALUE;

  function set(patch: Partial<SubSpaceHsl>) {
    onChange({ ...current, ...patch });
  }

  const satTrack = `linear-gradient(to right, ${subSpaceHslToCss({ h: current.h, s: 0, l: current.l })}, ${subSpaceHslToCss({ h: current.h, s: 100, l: current.l })})`;
  const lightTrack = `linear-gradient(to right, ${subSpaceHslToCss({ h: current.h, s: current.s, l: 0 })}, ${subSpaceHslToCss({ h: current.h, s: current.s, l: 50 })}, ${subSpaceHslToCss({ h: current.h, s: current.s, l: 100 })})`;

  return (
    <div className="hue-slider">
      <div className="hue-slider-presets">
        {SPACE_COLOR_PRESETS.map((preset, i) => (
          <button
            key={i}
            type="button"
            className="hue-slider-preset"
            style={{ background: subSpaceHslToCss(preset) }}
            title={`H ${preset.h}° S ${preset.s}% L ${preset.l}%`}
            onClick={() => onChange(preset)}
          />
        ))}
      </div>

      <div className="hue-slider-row">
        <span
          className="hue-slider-swatch"
          style={{ background: value !== null ? subSpaceHslToCss(current) : "transparent" }}
        />
        <input
          type="range"
          min={0}
          max={359}
          value={current.h}
          onChange={(e) => set({ h: Number(e.target.value) })}
          className="hue-slider-input"
          style={{ background: HUE_TRACK_GRADIENT }}
          aria-label="Hue"
        />
        {value !== null && (
          <button type="button" className="hue-slider-clear" onClick={() => onChange(null)}>
            Clear
          </button>
        )}
      </div>

      <div className="hue-slider-row hue-slider-row-secondary">
        <span className="hue-slider-sub-label">Saturation</span>
        <input
          type="range"
          min={0}
          max={100}
          value={current.s}
          onChange={(e) => set({ s: Number(e.target.value) })}
          className="hue-slider-input"
          style={{ background: satTrack }}
          aria-label="Saturation"
        />
      </div>

      <div className="hue-slider-row hue-slider-row-secondary">
        <span className="hue-slider-sub-label">Brightness</span>
        <input
          type="range"
          min={0}
          max={100}
          value={current.l}
          onChange={(e) => set({ l: Number(e.target.value) })}
          className="hue-slider-input"
          style={{ background: lightTrack }}
          aria-label="Brightness"
        />
      </div>
    </div>
  );
}
