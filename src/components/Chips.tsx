"use client";
import { chipHex, paintsOf } from "@/content/cars";
import type { Copy } from "@/content/copy";
import { setPaint, useStore } from "@/lib/store";

/** Pemilih warna cat. Dipakai di film, katalog, dan dossier, semuanya berbagi pilihan yang sama. */
export function Chips({ id, c, size = "md", showName = true }: { id: string; c: Copy; size?: "sm" | "md" | "lg"; showName?: boolean }) {
  const current = useStore((s) => s.paint[id]);
  const paints = paintsOf(id);
  const active = paints.find((paint) => paint.slug === current) ?? paints[0];
  return (
    <div className={`chips chips--${size}`}>
      <div className="chips__row" role="group" aria-label={c.car.paintPick}>
        {paints.map((paint) => (
          <button
            key={paint.slug}
            type="button"
            className="chip"
            aria-pressed={paint.slug === active.slug}
            aria-label={paint.name}
            title={paint.name}
            data-finish={paint.finish}
            style={{ "--chip": chipHex(paint) } as React.CSSProperties}
            onClick={() => setPaint(id, paint.slug)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>
      {showName && (
        <p className="chips__name" aria-live="polite">
          <span>{c.car.paint}</span> {active.name}
          {active.finish === "matte" ? ` (${c.car.matte})` : ""}
        </p>
      )}
    </div>
  );
}
