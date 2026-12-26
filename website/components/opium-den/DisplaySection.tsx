import type { ReactNode } from "react";
import styles from "./hifi.module.css";

/** one zone of the live section's display: its name in a bracket line along the top, with room for a link at the end. */
export default function DisplaySection({
  id,
  name,
  action,
  className = "",
  children,
}: {
  id?: string;
  name: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`mt-14 scroll-mt-8 ${className}`}>
      <div className="mb-6 flex items-center gap-4">
        <div className={styles.bracket}>
          <h2 className={styles.label}>{name}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
