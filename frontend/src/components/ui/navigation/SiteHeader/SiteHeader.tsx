import Link from "next/link";
import { Icon } from "@/components/ui/base/Icon";
import styles from "./SiteHeader.module.css";

export function SiteHeader({ onBrand }: { onBrand?: () => void }) {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand} onClick={onBrand} aria-label="Quantum Secret Sharing">
        <BrandMark />
        <span className={styles.full} aria-hidden="true">Quantum Secret Sharing</span>
        <span className={styles.short} aria-hidden="true">QSS</span>
      </Link>
    </header>
  );
}

export function BrandMark() {
  return <Icon name="brand" size={26} className={styles.mark} />;
}
