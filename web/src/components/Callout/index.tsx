import type { ReactNode } from "react";
import styles from "./style.module.css";

export default function Callout({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <aside className={styles.callout} id={id}>
      <span className={styles.mark} aria-hidden="true">★</span>
      <div>{children}</div>
    </aside>
  );
}
