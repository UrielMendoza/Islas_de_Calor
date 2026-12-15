import { Fragment } from "react";
import { AFILIACIONES, AUTORES } from "../credits";

/** Autores con superíndice de afiliación y lista de afiliaciones. */
export function Authors({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p className="authors-names">
        {AUTORES.map((a, i) => (
          <Fragment key={a.nombre}>
            {i > 0 && (i === AUTORES.length - 1 ? " y " : ", ")}
            {a.nombre}
            <sup>{a.af}</sup>
          </Fragment>
        ))}
      </p>
      <ol className="authors-aff">
        {AFILIACIONES.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ol>
    </div>
  );
}
