"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ListIcon, LockIcon } from "@/components/ui/Icon";
import { TipBody, Tooltip } from "@/components/ui/Tooltip";
import { holdings, type Holdings, type Item } from "@/domain/holdings";
import type { Vault } from "@/hooks/useVault";
import { cx } from "@/lib/cx";
import { HolderAvatar, holderColor } from "../HolderAvatar";
import { CheatSheet } from "./CheatSheet";
import styles from "./HoldingsPanel.module.css";

/** What the vault, each holder and everyone hold at the step being shown. */
function holdingsOf(vault: Vault): Holdings {
  const { cfg, step, sub } = vault;
  return holdings({
    rule: cfg.rule,
    holders: cfg.holders,
    at: step * 10 + sub,
    file: Boolean(vault.file),
    key: Boolean(vault.vkey),
    rounds: Boolean(vault.dist) && (step > 2 || sub >= 1),
    accepted: Boolean(vault.shares),
    keys: Boolean(vault.keys),
    sealed: Boolean(vault.sealed),
    combined: vault.result ? vault.present.filter((id) => vault.shares?.some((s) => s.holderId === id)) : null,
    rebuilt: Boolean(vault.result?.ok),
    opened: Boolean(vault.opened),
    measuring: vault.measuring,
  });
}

const hasFresh = (h: Holdings) => [...h.vault, ...h.public, ...h.holders.flatMap((x) => x.items)].some((i) => i.fresh);

/** Header button that opens the guide. A dot shows when this step added something. */
export function HoldingsButton({ vault, open, onToggle }: { vault: Vault; open: boolean; onToggle: () => void }) {
  const fresh = hasFresh(holdingsOf(vault));
  return (
    <button type="button" className={cx(styles.menuBtn, open && styles.menuOn)} onClick={onToggle} aria-expanded={open} aria-controls="holdings-dock" aria-label="Guide">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
        <path d="M14.5 4.5v15M17 8.5h1M17 11.5h1M17 14.5h1" />
      </svg>
      {fresh && !open && <span className={styles.dot} />}
    </button>
  );
}

/** The guide: a dock that slides in from the right. Participants (who holds what, step by step), then the symbols, formulas, process and references. */
export function HoldingsDock({ vault, open, onClose }: { vault: Vault; open: boolean; onClose: () => void }) {
  const { cfg, step, sub } = vault;
  const h = holdingsOf(vault);
  const kicker = vault.substeps[step] ? `${step + 1}.${sub + 1}` : `${step + 1}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (!open) setTip(null);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="dock"
          onScroll={() => setTip(null)}
          id="holdings-dock"
          className={styles.dock}
          aria-label="Guide"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", stiffness: 320, damping: 34 }}
        >
          <header className={styles.head}>
            <b>Guide</b>
            <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>
          <details open>
            <summary>
              Participants <span className={styles.at}>at step {kicker}</span>
            </summary>
            <div className={cx(styles.board, styles.tiles)}>
              <div className={styles.rows}>
                <Row who={<span className={styles.vaultIcon}>V</span>} name="Vault" owner="the vault" items={h.vault} onTip={setTip} />
                <AnimatePresence initial={false}>
                  {h.holders.map(({ holder, items }) => (
                    <motion.div key={holder.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                      <Row
                        who={<HolderAvatar holder={holder} color={holderColor(cfg.holders, holder.id)} size={22} />}
                        name={holder.name}
                        owner={holder.name || "this holder"}
                        items={items}
                        onTip={setTip}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
                <Row
                  who={
                    <span className={styles.pubIcon}>
                      <ListIcon size={13} />
                    </span>
                  }
                  name="Public"
                  owner="everyone"
                  items={h.public}
                  onTip={setTip}
                />
              </div>
              <p className={styles.legend}>
                <i className={styles.secret} /> secret <i className={styles.public} /> public <i className={styles.new} /> new at this step
              </p>
            </div>
          </details>
          <CheatSheet rule={cfg.rule} n={cfg.holders.length} />
        </motion.aside>
      )}
      {open && tip && <ItemTip key="tip" tip={tip} />}
    </AnimatePresence>
  );
}

interface Tip {
  item: Item;
  owner: string;
  rect: DOMRect;
}

function Row({ who, name, owner, items, onTip }: { who: React.ReactNode; name: string; owner: string; items: Item[]; onTip: (t: Tip | null) => void }) {
  const show = (item: Item) => (e: React.SyntheticEvent<HTMLElement>) => onTip({ item, owner, rect: e.currentTarget.getBoundingClientRect() });
  const hide = () => onTip(null);
  return (
    <section className={styles.row}>
      <span className={styles.name}>
        {who}
        {name}
      </span>
      <div className={styles.items}>
        <AnimatePresence initial={false} mode="popLayout">
          {items.length === 0 && (
            <motion.span key="none" className={styles.none} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              nothing yet
            </motion.span>
          )}
          {items.map((it) => (
            <motion.span
              key={it.id}
              layout
              className={cx(styles.item, it.secret ? styles.isSecret : styles.isPublic, it.fresh && styles.fresh, it.live && styles.live)}
              tabIndex={0}
              aria-label={`${it.label}${it.locked ? " (locked)" : ""}: ${it.note}`}
              onMouseEnter={show(it)}
              onMouseLeave={hide}
              onFocus={show(it)}
              onBlur={hide}
              onClick={show(it)}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ type: "spring", stiffness: 300, damping: 22 }}
            >
              {/* a renamed item (rᵢ → Sᵢ) flips to its new name */}
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={it.label}
                  className={styles.label}
                  initial={{ rotateX: 90, opacity: 0 }}
                  animate={{ rotateX: 0, opacity: 1 }}
                  exit={{ rotateX: -90, opacity: 0 }}
                  transition={{ duration: 0.45, delay: 0.15 }}
                >
                  {it.label}
                  {it.locked && <LockIcon size={12} className={styles.lock} />}
                </motion.span>
              </AnimatePresence>
              {it.live && <Flicker />}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}

/** A few bits that keep changing, while the qubits are still being measured. */
function Flicker() {
  const [bits, setBits] = useState("0101");
  useEffect(() => {
    const t = setInterval(() => setBits(Array.from({ length: 4 }, () => (Math.random() < 0.5 ? "0" : "1")).join("")), 90);
    return () => clearInterval(t);
  }, []);
  return (
    <span className={styles.flicker} aria-hidden="true">
      {bits}
    </span>
  );
}

/** What one item is and who can see it. */
function ItemTip({ tip }: { tip: Tip }) {
  const { item, owner, rect } = tip;
  const who = owner === "everyone" ? "Public: anyone can see it" : item.secret ? `Secret: only ${owner}` : `Public, held by ${owner}`;
  return (
    <Tooltip rect={rect}>
      <TipBody label={item.label} tag={who} tagClass={item.secret && owner !== "everyone" ? styles.tipSecret : styles.tipPublic}>
        {item.note}
      </TipBody>
      {(item.fresh || item.live) && <span className={styles.tipNew}>{item.live ? "changing while the rounds run" : "new at this step"}</span>}
    </Tooltip>
  );
}
