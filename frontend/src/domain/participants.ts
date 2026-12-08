// AI-assisted (ChatGPT): wiring the default gate and readout noise probabilities into the vault config.
import { NOISE_DEFAULT } from "./protocol";
import type { Holder, VaultConfig } from "./vault";

const DEFAULT_HOLDERS: Holder[] = [
  { id: "h1", name: "Alice", role: "Founder" },
  { id: "h2", name: "Bob", role: "Founder" },
  { id: "h3", name: "Charlie", role: "Founder" },
];
export const EXTRA_HOLDERS: Omit<Holder, "id">[] = [
  { name: "Dave", role: "Founder" },
  { name: "Erin", role: "Founder" },
  { name: "Frank", role: "Founder" },
];

export const HOLDER_COLORS = ["#6ab2e0", "#e8b23a", "#b48cf2", "#4cc38a", "#f68a4c", "#f0649e"];

export const DEFAULT_CONFIG: VaultConfig = { holders: DEFAULT_HOLDERS, rule: "all", k: 2, eve: [], noise: "none", ...NOISE_DEFAULT, suppress: false };

export type Channel = "normal" | "eve" | "noisy";
export const CHANNELS: { value: Channel; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "eve", label: "Eavesdropper" },
  { value: "noisy", label: "Noisy" },
];

export const channelOf = (cfg: VaultConfig): Channel => (cfg.eve.length ? "eve" : cfg.noise === "high" ? "noisy" : "normal");

export function withChannel(cfg: VaultConfig, ch: Channel): Partial<VaultConfig> {
  return { eve: ch === "eve" ? [(cfg.holders[1] ?? cfg.holders[0]).id] : [], noise: ch === "noisy" ? "high" : "none" };
}
