import type { ReactNode } from "react";

/** A Telugu line with its small English gloss underneath, for judges who do not read Telugu. */
export function Te({ te, en, as = "div", className = "" }: { te: ReactNode; en: ReactNode; as?: "div" | "span" | "h1" | "h2" | "h3"; className?: string }) {
  const Tag = as;
  return (
    <Tag className={`te-pair ${className}`}>
      <span className="te" lang="te">{te}</span>
      <span className="en" lang="en">{en}</span>
    </Tag>
  );
}
