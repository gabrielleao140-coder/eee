import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { createGame } from "../sim/game";
import { LEVEL_1 } from "../sim/level1";
import { enableTraining, tutorialSummary } from "../sim/tutorial";
import { EMPTY_HUD, useUI } from "../store";
import { Hud } from "./Hud";
import { HowTo } from "./HowTo";
import { LogisticsHowTo } from "./LogisticsHowTo";
import { MenuSystems } from "./MenuSystems";
import { TutorialHud } from "./TutorialHud";

function renderHtml(element: ReactElement): string {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(element);
  });
  const html = host.innerHTML;
  act(() => {
    root.unmount();
  });
  host.remove();
  return html;
}

afterEach(() => {
  useUI.setState({
    hud: EMPTY_HUD,
    trainingMode: false,
    trainedLevels: [false, false],
    players: 1,
    screen: "menu",
  });
});

describe("HUD de treino, seleção de fases e referência rápida", () => {
  it("renderiza checklist/botão pular, botão Começar fase ao concluir e oculta pontos/timer", () => {
    const g = createGame(LEVEL_1, 1, 1);
    enableTraining(g, 0);
    const summaryActive = tutorialSummary(g)!;

    useUI.setState({
      trainingMode: true,
      hud: { ...EMPTY_HUD, phase: "playing", timeLeft: 299, score: 150, tutorial: summaryActive },
    });
    const hudHtml = renderHtml(<Hud />);
    expect(hudHtml).toContain("Treino 1");
    expect(hudHtml).toContain("Pular treino");
    expect(hudHtml).not.toContain("Pontos");
    expect(hudHtml).not.toContain("Turno");

    const stepHtml = renderHtml(<TutorialHud />);
    expect(stepHtml).toContain("Mover e pegar na esteira");

    useUI.setState({
      hud: {
        ...EMPTY_HUD,
        tutorial: { ...summaryActive, done: true, skipped: false },
      },
    });
    const completedHtml = renderHtml(<TutorialHud />);
    expect(completedHtml).toContain("Treino concluído!");
    expect(completedHtml).toContain("Começar fase");

    const menuHtml = renderHtml(<MenuSystems />);
    expect(menuHtml).toContain("Treino");

    const howToHtml = renderHtml(<HowTo />);
    expect(howToHtml).toContain("Referência rápida");

    const logisticsHowToHtml = renderHtml(<LogisticsHowTo level={1} />);
    expect(logisticsHowToHtml).toContain("Armazenagem e entrega");
    expect(logisticsHowToHtml).toContain("Terminal de Distribuição");

    useUI.getState().startTraining(0);
    expect(useUI.getState().trainingMode).toBe(true);
    useUI.getState().bankCoins(100);
    expect(useUI.getState().progress.coins).toBe(0);
  });
});
