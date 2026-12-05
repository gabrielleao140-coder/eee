import { describe, expect, it, vi } from "vitest";

vi.mock("@react-three/drei", () => ({
  useGLTF: Object.assign(() => ({ scene: {} }), { preload: vi.fn() }),
}));

import { SKIN_TONES, skinForCharacter } from "./models";

describe("skinForCharacter", () => {
  it("retorna o tom da Lumi para índices pares e do Beni para ímpares", () => {
    expect(skinForCharacter(0)).toBe(SKIN_TONES.lumi);
    expect(skinForCharacter(1)).toBe(SKIN_TONES.beni);
    expect(skinForCharacter(4)).toBe(SKIN_TONES.lumi);
    expect(skinForCharacter(5)).toBe(SKIN_TONES.beni);
  });

  it("cobre os 4 slots de jogadores alinhados com CHARACTERS", () => {
    const slots = [0, 1, 2, 3].map((idx) => skinForCharacter(idx));
    expect(slots).toEqual([SKIN_TONES.lumi, SKIN_TONES.beni, SKIN_TONES.lumi, SKIN_TONES.beni]);
  });
});
