/*
 * From Uiverse.io by risabbir - https://uiverse.io/risabbir/good-chicken-7
 * MIT License, Copyright (c) risabbir (R. Sabbir)
 *
 * Animasyonlu cam seçim düğmesi (stiller: src/app/globals.css → .ao-glass-*).
 * Tek seçim için type="radio" (yuvarlak), çoklu seçim için type="checkbox" (kare + onay işareti).
 */
import type { HTMLAttributes, ReactNode } from "react";

type Props = {
  type?: "radio" | "checkbox";
  name?: string;
  checked: boolean;
  onChange: () => void;
  /** 0: kil, 1: leylak, 2: adaçayı — orijinaldeki nth-child renkleri gibi sırayla döner. */
  tone?: number;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLLabelElement>, "onChange" | "children">;

export function GlassOption({ type = "radio", name, checked, onChange, tone = 0, children, ...rest }: Props) {
  return (
    <label className="ao-glass-label" data-tone={tone % 3} data-kind={type} {...rest}>
      <input type={type} name={name} checked={checked} onChange={onChange} className="ao-glass-input" />
      <span className="ao-glass-custom" />
      <span className="ao-glass-text">{children}</span>
    </label>
  );
}

export function GlassGroup({
  row,
  children,
  label,
  kind = "checkbox",
}: {
  row?: boolean;
  children: ReactNode;
  label?: string;
  kind?: "radio" | "checkbox";
}) {
  return (
    <div
      role={kind === "radio" ? "radiogroup" : "group"}
      aria-label={label}
      className={`ao-glass-group ${row ? "ao-glass-group--row" : ""}`}
    >
      {children}
    </div>
  );
}
