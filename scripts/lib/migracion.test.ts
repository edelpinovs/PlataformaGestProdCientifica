import { describe, expect, it } from "vitest";
import { columnasComunes, consultaInsercion, migracionesFaltantes, validarDestino } from "./migracion";

const origen = "postgresql://u:c@aws-0-region.pooler.supabase.com:5432/postgres";

describe("validarDestino", () => {
  it("acepta la base interna de la instalación", () => {
    expect(() => validarDestino("postgresql://u:c@db:5432/postgres", origen)).not.toThrow();
  });
  it("rechaza vaciar una base que no sea la interna", () => {
    expect(() => validarDestino(origen, origen)).toThrow("base interna");
  });
  it("rechaza copiar una base sobre sí misma", () => {
    expect(() => validarDestino("postgresql://u:c@db/postgres", "postgresql://x:y@db:5432/postgres")).toThrow(
      "la misma base",
    );
  });
});

describe("compatibilidad entre instalaciones", () => {
  it("lista las migraciones que faltan en el destino", () => {
    expect(migracionesFaltantes(["a", "b"], ["a"])).toEqual(["b"]);
    expect(migracionesFaltantes(["a"], ["a", "b"])).toEqual([]);
  });
  it("separa las columnas que el destino no tiene", () => {
    expect(columnasComunes(["id", "nueva"], ["id", "otra"])).toEqual({ comunes: ["id"], sinDestino: ["nueva"] });
  });
  it("arma la inserción con identificadores citados", () => {
    expect(consultaInsercion({ esquema: "public", nombre: "Perfil" }, ["id"])).toBe(
      'INSERT INTO "public"."Perfil" ("id") SELECT "id" FROM jsonb_populate_recordset(NULL::"public"."Perfil", $1::jsonb)',
    );
  });
});
