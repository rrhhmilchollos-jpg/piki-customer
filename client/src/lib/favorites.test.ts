import { describe, expect, it } from "vitest";
import { FAVORITES_STORAGE_KEY, parseFavoriteIds, readFavoriteIds, toggleFavoriteId } from "./favorites";

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

describe("favoritos del cliente", () => {
  it("marca y desmarca un restaurante y conserva el resto", () => {
    const storage = memory();
    expect(toggleFavoriteId("kazoku", storage)).toBe(true);
    expect(toggleFavoriteId("eleven", storage)).toBe(true);
    expect([...readFavoriteIds(storage)]).toEqual(["kazoku", "eleven"]);
    expect(toggleFavoriteId("kazoku", storage)).toBe(false);
    expect([...readFavoriteIds(storage)]).toEqual(["eleven"]);
    expect(storage.data.get(FAVORITES_STORAGE_KEY)).toBe('["eleven"]');
  });

  it("devuelve la misma referencia mientras no cambian los datos para no provocar renders infinitos", () => {
    const storage = memory();
    toggleFavoriteId("a", storage);
    expect(readFavoriteIds(storage)).toBe(readFavoriteIds(storage));
  });

  it("ignora datos corruptos, duplicados y valores que no son identificadores", () => {
    expect(parseFavoriteIds("no es json")).toEqual([]);
    expect(parseFavoriteIds('{"a":1}')).toEqual([]);
    expect(parseFavoriteIds('["a","a",1,null,"b",""]')).toEqual(["a", "b"]);
    expect(parseFavoriteIds(null)).toEqual([]);
  });

  it("no confirma un favorito si el almacenamiento está bloqueado", () => {
    const blocked = { getItem: () => null, setItem: () => { throw new Error("bloqueado"); } };
    expect(toggleFavoriteId("a", blocked)).toBe(false);
  });
});
