import { describe, expect, it } from "vitest";
import { BINDINGS, gamepadToInput, keyboardToInput } from "./input";

describe("controles", () => {
  it("W/↑ anda para o fundo da fábrica (-Z) e D/→ para a direita (+X)", () => {
    const p1 = keyboardToInput(new Set(["KeyW", "KeyD"]), new Set(), BINDINGS[0]!);
    expect(p1.moveZ).toBe(-1);
    expect(p1.moveX).toBe(1);
    const p2 = keyboardToInput(new Set(["ArrowUp", "ArrowRight"]), new Set(), BINDINGS[1]!);
    expect(p2.moveZ).toBe(-1);
    expect(p2.moveX).toBe(1);
  });

  it("três botões: Pegar/Soltar, Interagir, Dash/Arremessar", () => {
    const i = keyboardToInput(new Set(["KeyE"]), new Set(["Space", "ShiftLeft"]), BINDINGS[0]!);
    expect(i).toMatchObject({ pick: true, interact: true, dash: true });
  });

  it("controle: analógico para cima é -Z, mesmo sinal do teclado", () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    const i = gamepadToInput({ axes: [0, -1], buttons }, 7);
    expect(i.moveZ).toBeLessThan(-0.9);
  });

  it("jogador 2 gira a câmera com Vírgula e Ponto e controles leem analógico direito", () => {
    expect(BINDINGS[1]?.lookLeft).toContain("Comma");
    expect(BINDINGS[1]?.lookRight).toContain("Period");
    const left = keyboardToInput(new Set(["Comma"]), new Set(), BINDINGS[1]!);
    const right = keyboardToInput(new Set(["Period"]), new Set(), BINDINGS[1]!);
    expect(left.lookX).toBeLessThan(0);
    expect(right.lookX).toBeGreaterThan(0);

    const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
    buttons[11] = { pressed: true };
    const pad = gamepadToInput({ axes: [0, 0, 0.75, -0.5], buttons }, 9);
    expect(pad.lookX).toBeGreaterThan(0);
    expect(pad.lookY).toBeLessThan(0);
    expect(pad.cameraToggle).toBe(true);
  });
});
