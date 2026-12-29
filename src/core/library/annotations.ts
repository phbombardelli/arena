import type { Vec2 } from '@core/geometry/vec';
import { newId } from '@core/model/ids';
import type { InfoBox, InfoBoxField, HeightTable, TextLabel } from '@core/model/types';
import { localizeDefault, t } from '@core/i18n/i18n';
import type { MessageKey } from '@core/i18n/messages';

/**
 * Anotações da folha: texto livre, quadro técnico e tabela de alturas.
 *
 * Duas decisões vêm do próprio modelo e valem repetir aqui, porque
 * explicam o porquê de dois sistemas de coordenadas convivendo:
 *
 * - O TEXTO livre mora em metros do terreno. Ele nomeia coisas da pista
 *   ("entrada", "aquecimento") e tem que acompanhar o desenho quando a
 *   escala muda.
 * - O QUADRO e a TABELA moram em milímetros de papel. Eles são da folha,
 *   não do terreno: mudar a escala do croqui não pode encolher a letra do
 *   quadro técnico nem tirá-lo do canto onde foi posto.
 */

export function createTextLabel(pos: Vec2, text = t('texto.padrao')): TextLabel {
  return {
    id: newId('txt'),
    kind: 'text',
    layer: 'annotations',
    locked: false,
    visible: true,
    scope: 'percurso',
    z: 0,
    pos,
    text,
    sizeMm: 3.5,
    align: 'start',
    rotation: 0,
    color: '#23282d',
    bold: false,
  };
}

const campo = (id: string, label: string, value = '', enabled = true): InfoBoxField => ({
  id,
  label,
  value,
  enabled,
});

/**
 * Campos do quadro técnico, na ordem em que os croquis os imprimem.
 *
 * Vêm dos planos oficiais (CBH e FEI): prova, tabela e artigo, altura,
 * velocidade, distância, tempo concedido e limite, número de obstáculos e
 * de esforços, e o desenhador. Nem toda prova usa todos — por isso cada
 * campo tem `enabled`, e desligar é mais rápido que digitar.
 *
 * A lista é um PONTO DE PARTIDA, não uma regra: o §44 proíbe validação
 * esportiva, então o programa não confere nada disso. Quem manda é quem
 * assina o croqui.
 */
const CAMPOS: [id: string, key: MessageKey, valor?: string, enabled?: boolean][] = [
  ['prova', 'quadro.prova'],
  ['tabela', 'quadro.tabela'],
  ['artigo', 'quadro.artigo'],
  ['altura', 'quadro.altura'],
  ['velocidade', 'quadro.velocidade', '350 m/min'],
  ['distancia', 'quadro.distancia'],
  ['tempo', 'quadro.tempo'],
  // Tempo ideal e faixa só valem nas provas que os usam (B-25).
  ['ideal', 'quadro.ideal', '', false],
  // Tempo Ótimo da CBH 2027 (decisão 111).
  ['otimo', 'quadro.otimo', '', false],
  ['faixa', 'quadro.faixa', '', false],
  ['limite', 'quadro.limite'],
  ['obstaculos', 'quadro.obstaculos'],
  ['esforcos', 'quadro.esforcos'],
  // Bloco do desempate (B-92): desligado até a prova ter desempate.
  ['dspOrdem', 'quadro.dspOrdem', '', false],
  ['dspVelocidade', 'quadro.dspVelocidade', '', false],
  ['dspDistancia', 'quadro.dspDistancia', '', false],
  ['dspTempo', 'quadro.dspTempo', '', false],
  ['dspOtimo', 'quadro.dspOtimo', '', false],
  ['dspLimite', 'quadro.dspLimite', '', false],
  // 2ª fase (B-95): desligada até a prova ser de duas fases. Com ela, a
  // tabela, a velocidade, a distância e os tempos de cima são os da 1ª.
  ['f2Tabela', 'quadro.f2Tabela', '', false],
  ['f2Velocidade', 'quadro.f2Velocidade', '', false],
  ['f2Distancia', 'quadro.f2Distancia', '', false],
  ['f2Tempo', 'quadro.f2Tempo', '', false],
  ['f2Limite', 'quadro.f2Limite', '', false],
  ['desenhador', 'quadro.desenhador'],
];

/** Campos do bloco do desempate, na ordem do quadro. */
export const CAMPOS_DESEMPATE = ['dspOrdem', 'dspVelocidade', 'dspDistancia', 'dspTempo', 'dspLimite'] as const;

/**
 * Liga ou desliga o bloco do desempate. Quadro de croqui antigo, sem os
 * campos, ganha os que faltam antes do desenhador (ou no fim).
 */
export function mostraDesempate(box: InfoBox, liga: boolean): void {
  for (const id of CAMPOS_DESEMPATE) {
    let campo = box.fields.find((f) => f.id === id);
    if (!campo) {
      if (!liga) continue;
      const [, key, valor] = CAMPOS.find(([c]) => c === id)!;
      campo = { id, label: t(key), value: valor ?? '', enabled: true };
      const desenhador = box.fields.findIndex((f) => f.id === 'desenhador');
      box.fields.splice(desenhador >= 0 ? desenhador : box.fields.length, 0, campo);
    }
    campo.enabled = liga;
  }
  // O Tempo Ótimo do desempate só é ligado pelo cálculo (aplicaTemposDesempate).
  const otimo = box.fields.find((f) => f.id === 'dspOtimo');
  if (otimo && !liga) otimo.enabled = false;
}

/** Campos da 2ª fase (B-95), na ordem do quadro. */
export const CAMPOS_FASE2 = ['f2Tabela', 'f2Velocidade', 'f2Distancia', 'f2Tempo', 'f2Limite'] as const;

/** Campos de cima que, numa prova em duas fases, são os da 1ª fase. */
export const CAMPOS_FASE1 = ['tabela', 'velocidade', 'distancia', 'tempo', 'ideal', 'otimo', 'faixa', 'limite'] as const;

/** Liga ou desliga o bloco da 2ª fase; quadro antigo ganha os campos que faltam. */
export function mostraFase2(box: InfoBox, liga: boolean): void {
  for (const id of CAMPOS_FASE2) {
    let campo = box.fields.find((f) => f.id === id);
    if (!campo) {
      if (!liga) continue;
      const [, key, valor] = CAMPOS.find(([c]) => c === id)!;
      campo = { id, label: t(key), value: valor ?? '', enabled: true };
      const depois = box.fields.findIndex((f) => f.id === 'desenhador');
      box.fields.splice(depois >= 0 ? depois : box.fields.length, 0, campo);
    }
    // A tabela da 2ª só aparece se a 1ª mostra a dela.
    campo.enabled = liga && (id !== 'f2Tabela' || box.fields.some((f) => f.id === 'tabela' && f.enabled));
  }
}

/** O bloco da 2ª fase está no quadro? */
export const temFase2 = (box: InfoBox): boolean =>
  box.fields.some((f) => f.id.startsWith('f2') && f.enabled);

/** O bloco do desempate está no quadro? */
export const temDesempate = (box: InfoBox): boolean =>
  box.fields.some((f) => f.id === 'dspOrdem' && f.enabled);

/** Os campos padrão, com o título na língua atual. */
export const camposPadrao = (): InfoBoxField[] => CAMPOS.map(([id, key, valor, enabled]) => campo(id, t(key), valor, enabled));

/**
 * Título de um campo como sai na folha: o padrão segue a língua da tela;
 * o que o usuário reescreveu fica como está.
 */
export function fieldLabel(f: InfoBoxField): string {
  const key = CAMPOS.find(([id]) => id === f.id)?.[1];
  // Até a 1.9.0 o tempo ideal saía "Optimum time" em inglês, que hoje é o
  // Tempo Ótimo: guardado assim, é o título padrão antigo.
  if (key === 'quadro.ideal' && f.label === 'Optimum time') return t(key);
  return key ? localizeDefault(f.label, key) : f.label;
}

export function createInfoBox(posMm: Vec2): InfoBox {
  return {
    id: newId('inf'),
    kind: 'infobox',
    layer: 'annotations',
    locked: false,
    visible: true,
    scope: 'percurso',
    z: 0,
    posMm,
    widthMm: 78,
    columns: 1,
    fields: camposPadrao(),
    style: { sizeMm: 3, borderMm: 0.3 },
  };
}

export function createHeightTable(posMm: Vec2): HeightTable {
  return {
    id: newId('alt'),
    kind: 'heighttable',
    layer: 'annotations',
    locked: false,
    visible: true,
    scope: 'percurso',
    z: 0,
    posMm,
    elementColumns: 2,
    showSpread: true,
    showNote: false,
    style: { sizeMm: 2.6, rowHeightMm: 5 },
  };
}
