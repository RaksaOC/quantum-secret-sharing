"use client";
// AI-assisted (ChatGPT): noisy-channel sliders and error-suppression switch.

import { Segmented } from "@/components/ui/controls/Segmented";
import ui from "@/components/ui/base/primitives/primitives.module.css";
import { cx } from "@/lib/cx";
import {
  CHANNELS,
  EXTRA_HOLDERS,
  channelOf,
  type Channel,
} from "@/domain/participants";
import { NOISE_MAX } from "@/domain/protocol";
import type { Rule } from "@/domain/vault";
import type { Vault } from "@/hooks/useVault";
import { NoiseIcon } from "@/components/vault/3-distribute/GhzCircuit";
import {
  HolderAvatar,
  holderColor,
} from "@/components/vault/shared/HolderAvatar";
import styles from "./VaultSetup.module.css";
import { Icon } from "@/components/ui/base/Icon";

export function VaultSetup({ vault }: { vault: Vault }) {
  const { cfg, setCfg } = vault;
  const n = cfg.holders.length;
  const channel = channelOf(cfg);

  const add = () => {
    const used = new Set(cfg.holders.map((h) => h.name));
    const extra = EXTRA_HOLDERS.find((x) => !used.has(x.name)) ?? {
      name: `Participant ${n + 1}`,
      role: "Founder",
    };
    setCfg({ holders: [...cfg.holders, { ...extra, id: `h${Date.now()}` }] });
  };

  return (
    <div className={styles.setup}>
      <div className={styles.block}>
        <div className={styles.head}>
          <span className={ui.label}>Participants</span>
          <span className={styles.count}>{n}</span>
        </div>
        <ul className={styles.people}>
          {cfg.holders.map((h) => (
            <li key={h.id}>
              <HolderAvatar
                holder={h}
                color={holderColor(cfg.holders, h.id)}
                size={30}
              />
              <input
                className={cx(ui.input, styles.name)}
                value={h.name}
                onChange={(e) =>
                  setCfg({
                    holders: cfg.holders.map((x) =>
                      x.id === h.id ? { ...x, name: e.target.value } : x,
                    ),
                  })
                }
                aria-label="Participant name"
              />
              <button
                className={styles.remove}
                onClick={() =>
                  setCfg({ holders: cfg.holders.filter((x) => x.id !== h.id) })
                }
                disabled={n <= 2}
                aria-label={`Remove ${h.name}`}
              >
                <Icon name="close" size={13} />
              </button>
            </li>
          ))}
        </ul>
        <button className={ui.textBtn} onClick={add} disabled={n >= 6}>
          + Add a participant
        </button>
      </div>

      <div className={styles.block}>
        <span className={ui.label}>Who must cooperate</span>
        <Segmented<Rule>
          value={cfg.rule}
          options={[
            { value: "all", label: `All ${n}` },
            { value: "threshold", label: "Any k (Shamir)" },
          ]}
          onChange={(rule) => setCfg({ rule })}
          label="Access policy"
        />
        {cfg.rule === "threshold" && (
          <div className={styles.k}>
            <span>Shares needed</span>
            <div className={styles.stepper}>
              <button
                onClick={() => setCfg({ k: cfg.k - 1 })}
                disabled={cfg.k <= 2}
                aria-label="Fewer"
              >
                −
              </button>
              <b>
                {cfg.k} of {n}
              </b>
              <button
                onClick={() => setCfg({ k: cfg.k + 1 })}
                disabled={cfg.k >= n}
                aria-label="More"
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={styles.block}>
        <span className={ui.label}>Channel</span>
        <Segmented<Channel>
          value={channel}
          options={CHANNELS}
          onChange={vault.setChannel}
          label="Channel"
        />
        {channel === "eve" && <EveBox vault={vault} />}
        {channel === "noisy" && <NoiseBox vault={vault} />}
      </div>
    </div>
  );
}

const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

// AI-assisted (<Copilot (gpt luna)>): styling of the Eve option (the tap buttons).
function EveBox({ vault }: { vault: Vault }) {
  const { cfg } = vault;
  const k = cfg.eve.length;
  return (
    <div className={cx(styles.box, styles.eveBox)}>
      <b className={styles.boxTitle}>Eve is listening</b>
      <div className={styles.taps}>
        {cfg.holders.map((h) => {
          const on = cfg.eve.includes(h.id);
          return (
            <button
              key={h.id}
              className={cx(styles.tap, on && styles.tapOn)}
              aria-pressed={on}
              onClick={() => vault.toggleTap(h.id)}
              disabled={on && k === 1}
            >
              <HolderAvatar
                holder={h}
                color={holderColor(cfg.holders, h.id)}
                size={20}
              />
              {h.name || "?"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NoiseBox({ vault }: { vault: Vault }) {
  const { cfg, setCfg } = vault;
  const sliders = [
    { key: "p", icon: "gate", what: "chance each gate scrambles its qubit" },
    { key: "r", icon: "readout", what: "chance each measured bit flips" },
  ] as const;
  return (
    <div className={cx(styles.box, styles.noiseBox)}>
      <b className={styles.boxTitle}>Noisy channel</b>
      {sliders.map(({ key, icon, what }) => (
        <label key={key} className={styles.slider}>
          <span className={styles.sliderHead}>
            <span className={styles.sliderName}>
              <NoiseIcon kind={icon} /> <i>{key}</i> = {pct(cfg[key])}
            </span>
            <span className={styles.sliderWhat}>{what}</span>
          </span>
          <input
            type="range"
            min={0}
            max={NOISE_MAX[key] * 100}
            step={0.5}
            value={Math.round(cfg[key] * 1000) / 10}
            onChange={(e) => setCfg({ [key]: Number(e.target.value) / 100 })}
            aria-label={`${key === "p" ? "Gate" : "Readout"} error ${key}, percent`}
          />
        </label>
      ))}
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={cfg.suppress}
          onChange={(e) => setCfg({ suppress: e.target.checked })}
        />
        <span>
          <b>Error suppression</b>, the Y basis as one gate instead of S† then
          H, so each Y qubit meets noise once, not twice
        </span>
      </label>
    </div>
  );
}
