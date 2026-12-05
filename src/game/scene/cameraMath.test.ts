import { describe, expect, it } from "vitest";
import {
  CABIN_MAX_PITCH,
  CABIN_MAX_YAW,
  JACK_CAM_COLLISION_MARGIN,
  JACK_CAM_DISTANCE,
  JACK_CAM_HEIGHT,
  clampCabinEye,
  clampCabinLook,
  clampThirdPersonCamera,
  computeJackCameraPose,
  createCabinLook,
  forkliftCabinEye,
  forkliftTiltPitch,
  isWarehouseFirstPerson,
  smoothAngle,
  stepCabinLook,
  viewYawToWorldHeading,
} from "./cameraMath";

describe("câmera da cabine da empilhadeira", () => {
  it("limita o olhar ao redor em ±70° horizontal e ±25° vertical", () => {
    const over = clampCabinLook(Math.PI, -Math.PI);
    expect(over.yaw).toBeCloseTo(CABIN_MAX_YAW, 6);
    expect(over.pitch).toBeCloseTo(-CABIN_MAX_PITCH, 6);

    let look = createCabinLook();
    for (let i = 0; i < 40; i++) {
      look = stepCabinLook(look, -200, -200, 1 / 60);
    }
    expect(look.yaw).toBeCloseTo(CABIN_MAX_YAW, 6);
    expect(look.pitch).toBeCloseTo(CABIN_MAX_PITCH, 6);

    for (let i = 0; i < 80; i++) {
      look = stepCabinLook(look, 200, 200, 1 / 60);
    }
    expect(look.yaw).toBeCloseTo(-CABIN_MAX_YAW, 6);
    expect(look.pitch).toBeCloseTo(-CABIN_MAX_PITCH, 6);
  });

  it("retorna suavemente ao centro após soltar o controle do olhar", () => {
    let look = stepCabinLook(createCabinLook(), -180, -80, 1 / 60);
    expect(look.yaw).toBeGreaterThan(0);
    expect(look.pitch).toBeGreaterThan(0);

    // Durante o pequeno atraso de soltura mantém próximo do ângulo atual
    look = stepCabinLook(look, 0, 0, 0.05);
    const heldYaw = look.yaw;
    expect(heldYaw).toBeGreaterThan(0);

    // Após soltar continuamente volta ao centro (0, 0)
    for (let i = 0; i < 90; i++) {
      look = stepCabinLook(look, 0, 0, 1 / 30);
    }
    expect(look.yaw).toBe(0);
    expect(look.pitch).toBe(0);
  });

  it("inclina câmera ao elevar garfo acima de 0,9 e respeita reduced", () => {
    expect(forkliftTiltPitch(0.5, false)).toBe(0);
    expect(forkliftTiltPitch(0.9, false)).toBe(0);
    expect(forkliftTiltPitch(1.2, false)).toBeGreaterThan(0);
    expect(forkliftTiltPitch(1.2, true)).toBe(0);
  });

  it("suaviza heading pelo menor arco e protege a cabine contra colisão em paredes", () => {
    const a = smoothAngle(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.05);
    expect(Math.abs(a)).toBeGreaterThan(2.9);

    const eye = forkliftCabinEye(10, 5, 0);
    expect(eye.y).toBe(1.25);
    expect(eye.z).toBeCloseTo(4.9, 5);

    // Parede em tx = 10, tz = 4 (ocupando 3.5..4.5) mantém margem de segurança
    const clamped = clampCabinEye(10, 5, 10, 4.9, (tx, tz) => tx === 10 && tz === 4, 0.28);
    expect(clamped.z).toBeGreaterThanOrEqual(4.78);
  });
});

describe("câmera externa da paleteira (terceira pessoa)", () => {
  it("posiciona a câmera atrás e acima olhando sobre o personagem e a paleteira", () => {
    // yaw = 0 olha para -Z no modo a pé -> heading = PI
    const heading = viewYawToWorldHeading(0);
    expect(Math.sin(heading)).toBeCloseTo(0, 6);
    expect(Math.cos(heading)).toBeCloseTo(-1, 6);

    const pose = computeJackCameraPose({
      px: 10,
      pz: 10,
      jx: 10,
      jz: 9.38,
      heading,
      pitch: 0,
      isBlockedTile: () => false,
    });

    // Câmera fica atrás (+Z quando olhando para -Z) e acima do personagem
    expect(pose.position.x).toBeCloseTo(10, 5);
    expect(pose.position.z).toBeCloseTo(10 + JACK_CAM_DISTANCE, 5);
    expect(pose.position.y).toBeCloseTo(JACK_CAM_HEIGHT, 5);
    expect(pose.distance).toBeCloseTo(JACK_CAM_DISTANCE, 5);
    // Alvo fica à frente da paleteira (-Z)
    expect(pose.target.z).toBeLessThan(9.38);
  });

  it("não atravessa paredes nem prateleiras atrás ou em quinas", () => {
    // Personagem em (10, 10) olhando para +Z (heading = 0); câmera quer ir para z = 10 - 2.75 = 7.25.
    // Prateleira bloqueando o tile (10, 8), que ocupa z ∈ [7.5, 8.5].
    const isRack = (tx: number, tz: number) => tx === 10 && tz === 8;
    const pose = computeJackCameraPose({
      px: 10,
      pz: 10,
      jx: 10,
      jz: 10.62,
      heading: 0,
      pitch: 0,
      isBlockedTile: isRack,
    });

    // Câmera precisa parar antes da face z = 8.5 com margem de colisão
    expect(pose.position.z).toBeGreaterThanOrEqual(8.5 + JACK_CAM_COLLISION_MARGIN - 0.01);
    expect(pose.position.z).toBeLessThan(10);
    expect(pose.distance).toBeLessThan(JACK_CAM_DISTANCE);

    // Quina de prateleira em (9, 9) (ocupando x ∈ [8.5, 9.5], z ∈ [8.5, 9.5]) num raio diagonal
    const cornerSafe = clampThirdPersonCamera(
      10,
      10,
      8,
      8,
      (tx, tz) => tx === 9 && tz === 9,
      JACK_CAM_COLLISION_MARGIN,
    );
    const dx = Math.max(8.5, Math.min(9.5, cornerSafe.x)) - cornerSafe.x;
    const dz = Math.max(8.5, Math.min(9.5, cornerSafe.z)) - cornerSafe.z;
    expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(JACK_CAM_COLLISION_MARGIN - 0.01);
  });

  it("mantém a câmera fora de primeira pessoa na paleteira sem afetar a empilhadeira", () => {
    // Paleteira: sempre 3ª pessoa, independente da preferência de cabine da empilhadeira
    expect(isWarehouseFirstPerson("warehouse", null, 0, true)).toBe(false);
    expect(isWarehouseFirstPerson("warehouse", null, 0, false)).toBe(false);

    // A pé: 1ª pessoa
    expect(isWarehouseFirstPerson("warehouse", null, -1, true)).toBe(true);
    expect(isWarehouseFirstPerson("warehouse", null, -1, false)).toBe(true);

    // Empilhadeira: continua respeitando o alternador de cabine
    expect(isWarehouseFirstPerson("warehouse", "empilhadeira", -1, true)).toBe(true);
    expect(isWarehouseFirstPerson("warehouse", "empilhadeira", -1, false)).toBe(false);
  });
});
