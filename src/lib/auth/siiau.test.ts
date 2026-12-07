import { describe, expect, it } from "vitest";
import { clasificarValidacion, siiauActivo } from "./siiau";

describe("clasificarValidacion", () => {
  it("acepta cuando SIIAU devuelve un nombre", () => {
    expect(clasificarValidacion({ nombre: "Ana López" })).toBe("aceptada");
  });

  it("rechaza con respuesta false, aunque venga un nombre", () => {
    expect(clasificarValidacion({ respuesta: false })).toBe("rechazada");
    expect(clasificarValidacion({ respuesta: false, nombre: "Ana López" })).toBe("rechazada");
  });

  it("trata como inesperado un nombre vacío o ausente", () => {
    expect(clasificarValidacion({ nombre: "" })).toBe("inesperada");
    expect(clasificarValidacion({})).toBe("inesperada");
    expect(clasificarValidacion({ respuesta: true })).toBe("inesperada");
  });

  it("trata como inesperado lo que no es objeto", () => {
    expect(clasificarValidacion(null)).toBe("inesperada");
    expect(clasificarValidacion(undefined)).toBe("inesperada");
    expect(clasificarValidacion("ok")).toBe("inesperada");
  });
});

describe("siiauActivo", () => {
  it("está apagado salvo que haya dirección de SIIAU y llave del servidor", () => {
    expect(siiauActivo({})).toBe(false);
    expect(siiauActivo({ SIIAU_VALIDATE_URL: "http://siiau.invalid" })).toBe(false);
    expect(siiauActivo({ SUPABASE_SECRET_KEY: "ficticia" })).toBe(false);
    expect(siiauActivo({ SIIAU_VALIDATE_URL: "http://siiau.invalid", SUPABASE_SECRET_KEY: "ficticia" })).toBe(true);
  });
});
