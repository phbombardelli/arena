import type { Vec2 } from '@core/geometry/vec';
import type { ArranjoDaFolha, Meters, Millimeters, PageSetup } from '@core/scale/units';

/**
 * Modelo de dados do documento. Toda geometria em METROS; todo tamanho de
 * anotação (traço, corpo de texto, seta) em MILÍMETROS DE PAPEL.
 * Ver docs/DECISOES.md, decisões 1 e 3.
 */

export type ObjectId = string;

export type LayerId =
  | 'background'
  | 'arena'
  | 'paths'
  | 'obstacles'
  | 'ornaments'
  | 'annotations';

export const LAYER_ORDER: readonly LayerId[] = [
  'background',
  'arena',
  'paths',
  'obstacles',
  'ornaments',
  'annotations',
] as const;

export interface Layer {
  id: LayerId;
  label: string;
  visible: boolean;
  locked: boolean;
}

/**
 * A que parte do trabalho o objeto pertence.
 *
 * `pista` é o cenário: o contorno, a imagem de referência, as árvores, o
 * lago — coisas do local, que se configuram uma vez e depois não se quer
 * mais esbarrar nelas. `percurso` é o que muda a cada prova: obstáculos,
 * traçados, linhas de cronometragem, textos.
 *
 * A separação existe porque a pista cobre toda a área de trabalho: sem
 * ela, qualquer clique no vazio pegava o fundo em vez do que se queria.
 */
export type ObjectScope = 'pista' | 'percurso';

interface BaseObject {
  id: ObjectId;
  layer: LayerId;
  locked: boolean;
  visible: boolean;
  scope: ObjectScope;
  /** Ordem dentro da camada. */
  z: number;
  /**
   * Vínculo (decisão 61): objetos com o mesmo `group` se selecionam e se
   * movem juntos. Ausente = solto. Usado no cenário da pista.
   */
  group?: string;
  /**
   * Elemento de um exercício de ginástica (B-37): todos os do mesmo
   * exercício levam o mesmo `id` e os parâmetros, para "Editar ginástica"
   * redesenhar o conjunto. A âncora é o elemento que dá posição e direção.
   */
  exercise?: ExerciseTag;
}

export interface ExerciseTag {
  id: string;
  kind: ExerciseKind;
  params: unknown;
  /** Posição e giro da âncora no sistema do exercício (gerado em 0,0 → leste). */
  anchor?: { pos: Vec2; rotation: number };
}

export type ExerciseKind = 'cavaletes' | 'relogio' | 'pe-de-galinha' | 'leque';

/* ---------------------------------------------------------------- pista */

export type ArenaShape = 'rectangle' | 'polygon';

/**
 * Construção do local: arquibancada, área de concreto, prédio. Usa a mesma
 * geometria da pista (retângulo ou contorno livre) e pode ficar dentro ou
 * fora dela — é referência de cenário, não limite do traçado (decisão 54).
 */
export type StructureType = 'arquibancada' | 'concreto' | 'edificacao' | 'ilha' | 'rio' | 'lago' | 'outra';

export interface StructureInfo {
  type: StructureType;
  /** Texto escrito no desenho: "Arquibancada", "Tribuna". Vazio = sem rótulo. */
  label: string;
  /** Tamanho da letra do rótulo, em mm de papel. Ausente = padrão (2,8). */
  labelSizeMm?: number;
  /** Giro do rótulo, em graus. Ausente = acompanha a aresta mais longa. */
  labelRotation?: number;
  /** Deslocamento do rótulo a partir do centro, em metros (decisão 70). */
  labelOffsetM?: Vec2;
}
export type CornerStyle = 'square' | 'rounded' | 'chamfer';

export interface Arena extends BaseObject {
  kind: 'arena';
  shape: ArenaShape;
  /** Canto superior esquerdo, para shape 'rectangle'. */
  origin: Vec2;
  widthM: Meters;
  heightM: Meters;
  /** Vértices em metros, para shape 'polygon'. */
  points: Vec2[];
  corner: { style: CornerStyle; radiusM: Meters };
  /** Régua de metros impressa no perímetro, como nos croquis FEI. */
  perimeterRuler: {
    visible: boolean;
    stepM: Meters;
    labelEveryM: Meters;
    sides: { top: boolean; right: boolean; bottom: boolean; left: boolean };
  };
  style: { strokeMm: Millimeters; fill: string; stroke: string };
  /**
   * Presente quando o contorno é uma CONSTRUÇÃO, e não a pista. Ausente ou
   * nulo é a pista — que é o que todo croqui antigo tem.
   */
  structure?: StructureInfo | null;
}

/* ----------------------------------------------------------- obstáculos */

export type ObstacleType = 'vertical' | 'oxer' | 'triplice' | 'muro' | 'plano' | 'cavalete' | 'x';

export interface ObstacleElement {
  /** Altura em metros. `null` = não informada. */
  height: Meters | null;
  label?: string;
}

/** Peças do 1º plano, na folha de especificação (B-108). */
export type TipoPeca = 'vara' | 'testeira' | 'painel' | 'portao' | 'muro';

/**
 * Uma peça do 1º plano. Alturas em centímetros, uma por ponta (no poste da
 * esquerda e no da direita, vistos da aproximação): é o que permite leque
 * e Z. Na vara é o centro dela; nas peças sólidas, o topo.
 */
export interface PecaMontagem {
  tipo: TipoPeca;
  esq: number;
  dir: number;
}

/**
 * Como o 1º plano é montado (B-108): as peças na ordem de montagem, de
 * baixo para cima. Os outros planos têm sempre uma vara reta, na altura
 * do elemento. O topo da pilha é a altura do 1º elemento.
 */
export interface Montagem {
  pecas: PecaMontagem[];
}

export type BarStyle = 'lisa' | 'listrada' | 'pontas';

/** Aparência das varas. Só se aplica aos tipos que têm vara. */
export interface BarAppearance {
  style: BarStyle;
  color: string;
  accent: string;
  /** Número de faixas no estilo listrado. */
  stripes: number;
}

/**
 * Lâmina de água acoplada a um vertical ou oxer. Não é um tipo de
 * obstáculo: é uma opção dele, e por construção fica sempre paralela à
 * frente — só a posição ao longo da profundidade é ajustável.
 */
export interface LiverpoolOption {
  enabled: boolean;
  /** Comprimento da lâmina, ao longo da frente. Padrão 3 m. */
  widthM: Meters;
  /** Profundidade da lâmina. Padrão 0,50 m. */
  spreadM: Meters;
  /** Deslocamento na profundidade, a partir do centro do obstáculo. */
  offsetM: Meters;
  color: string;
}

/**
 * Suporte das varas em vista superior.
 *
 * `paraflanco` é o padrão: sem ele o obstáculo parece uma vara solta no
 * chão. `pilar` desenha só o montante, e `nenhum` deixa a vara no chão de
 * propósito — há obstáculo assim.
 */
export type WingStyle = 'paraflanco' | 'pilar' | 'nenhum';

export interface WingsAppearance {
  style: WingStyle;
  /** Espessura do paraflanco, medida ao longo da frente. */
  widthM: Meters;
  /** Profundidade mínima; um oxer usa a própria largura de salto se maior. */
  depthM: Meters;
  color: string;
}

/** Rótulo do obstáculo. `auto` posiciona sozinho, fugindo do corpo e da seta. */
export interface ObstacleLabel {
  visible: boolean;
  auto: boolean;
  /** Deslocamento no sistema LOCAL do obstáculo, em metros. */
  offsetM: Vec2;
}

export interface Obstacle extends BaseObject {
  kind: 'obstacle';
  type: ObstacleType;
  /** Centro geométrico do obstáculo. */
  pos: Vec2;
  /** Absoluta, em graus horários. Nunca acumulada. */
  rotation: number;
  /** Frente do obstáculo (largura da barra). */
  faceWidthM: Meters;
  /** Profundidade real, para oxer/tríplice/rio. `null` quando não se aplica. */
  spreadM: Meters | null;
  /** Texto livre: "7", "10", "" — numeração manual (§14). */
  number: string;
  letter: 'A' | 'B' | 'C' | '';
  elements: ObstacleElement[];
  bar: BarAppearance;
  wings: WingsAppearance;
  liverpool: LiverpoolOption;
  /** `both`: seta para os dois lados — salto de sentido duplo (B-37). */
  arrow: { visible: boolean; reversed: boolean; lengthMm: Millimeters; both?: boolean };
  /** Rótulo de alturas ao lado do obstáculo, como no croqui de referência. */
  heightLabel: ObstacleLabel;
  numberLabel: ObstacleLabel;
  note: string;
  /**
   * Obstáculo acrescentado só para o desempate (B-92): fica fora da
   * contagem e da ordem do percurso, ganha número depois do último e sai
   * na folha com a etiqueta "Só desempate".
   */
  soDesempate?: true;
  /** Montagem do 1º plano (B-108). Ausente = varas paralelas, a padrão. */
  montagem?: Montagem;
}

/* -------------------------------------------------------------- traçado */

export type NodeType = 'corner' | 'smooth';

export interface PathNode {
  pos: Vec2;
  type: NodeType;
  /** Alças relativas ao nó, em metros. `null` = segmento reto desse lado. */
  handleIn: Vec2 | null;
  handleOut: Vec2 | null;
  /**
   * Vínculo opcional a um obstáculo: mover ou girar o obstáculo arrasta o
   * nó junto (decisão 76). `at` guarda onde o obstáculo estava da última
   * vez — a diferença é o quanto o nó tem de andar.
   */
  anchor: {
    objectId: ObjectId;
    ref: 'takeoff' | 'landing' | 'center';
    at?: { pos: Vec2; rotation: number };
  } | null;
}

export type DashPreset = 'solid' | 'dashed' | 'dotted' | 'dashdot';

export interface DistanceLabel {
  visible: boolean;
  /** Deslocamento em relação ao ponto médio da perna, em metros. */
  offsetM: Vec2;
  decimals: number;
  color: string;
}

/**
 * Como as distâncias aparecem no croqui.
 *
 * `total` é o padrão: uma linha entre dois obstáculos mostra UM número,
 * como no croqui impresso. `trecho` mostra a distância de cada par de nós,
 * o que só faz sentido em traçado de poucos nós.
 */
export type DistanceMode = 'total' | 'trecho' | 'nenhum';

export interface CoursePath extends BaseObject {
  kind: 'path';
  nodes: PathNode[];
  /** Trechos medidos entre dois nós, cada um com seu rótulo de distância. */
  legs: { fromNode: number; toNode: number; label: DistanceLabel }[];
  distanceMode: DistanceMode;
  /** Rótulo do comprimento total, quando o modo é `total`. */
  totalLabel: DistanceLabel;
  style: { dash: DashPreset; strokeMm: Millimeters; color: string };
  /**
   * Distâncias entre obstáculos consecutivos que aparecem no croqui,
   * medidas ao longo deste traçado, de vara a vara. Chave "idDe>idPara";
   * ausente = oculta (decisão 54).
   */
  obstacleDistances: Record<string, boolean>;
  /**
   * Distâncias travadas (B-62), na mesma chave, com o valor em metros.
   * Depois de qualquer edição o programa repõe cada uma movendo o
   * obstáculo de destino sobre o traçado (decisão 76).
   */
  lockedDistances?: Record<string, number>;
  /** Corpo das letras das distâncias entre esforços, igual para todas (mm). */
  distanceSizeMm?: number;
  /**
   * Rótulo fixo sobre a linha, a `s` metros do começo (B-37): a distância
   * das saídas de um exercício de ginástica, que não tem numeração.
   */
  label?: {
    text: string;
    s: number;
    /**
     * Texto sempre na horizontal, fora da linha, do lado de fora (−normal),
     * mesmo com o exercício girado; `folgaM` afasta mais, para passar das
     * varas que a linha cruza.
     */
    deitado?: { folgaM: number };
  };
  /**
   * Traçado gerado pelos assistentes (automático ou por trechos). Rodar o
   * assistente de novo SUBSTITUI esse traçado em vez de empilhar outro por
   * cima (B-04). Ausente = desenhado à mão, que nunca é substituído.
   */
  assistant?: true;
  /** Traçado do desempate (B-92). Ausente = do percurso. */
  fase?: 'desempate';
}

/* ------------------------------------------------------------ anotações */

export interface TextLabel extends BaseObject {
  kind: 'text';
  pos: Vec2;
  text: string;
  sizeMm: Millimeters;
  align: 'start' | 'middle' | 'end';
  rotation: number;
  color: string;
  bold: boolean;
}

/**
 * Trena (B-64): uma medida entre dois pontos do terreno, desenhada como
 * cota e impressa — referência para armar a pista. O texto é de papel.
 */
export interface MeasureLine extends BaseObject {
  kind: 'measure';
  a: Vec2;
  b: Vec2;
  sizeMm: Millimeters;
  decimals: number;
  color: string;
  /**
   * Texto sempre na horizontal, afastado da linha para o lado de fora
   * (−normal de a→b), qualquer que seja o giro: as cotas dos exercícios de
   * ginástica, que giram com o exercício e têm de continuar legíveis.
   */
  textoDeitado?: true;
}

export interface InfoBoxField {
  id: string;
  label: string;
  value: string;
  enabled: boolean;
}

export interface InfoBox extends BaseObject {
  kind: 'infobox';
  /**
   * Quanto a arrumação da folha encolheu o item para a pista ficar maior
   * (0,7 a 1; ausente = tamanho cheio). Os tamanhos guardados já estão
   * encolhidos; dividindo por ele volta-se ao tamanho cheio.
   */
  reduzido?: number;
  /** Posição em milímetros de papel: o quadro é anotação, não geometria. */
  posMm: Vec2;
  /**
   * Posto à mão (arrastado ou com posição digitada): fica fora da
   * arrumação automática da folha (B-103) até "Rearrumar a folha".
   */
  livre?: true;
  widthMm: Millimeters;
  /**
   * Altura pedida (painel ou canto puxado): as linhas se repartem nela,
   * sem ficar mais baixas que 1,3× a letra. Ausente: a altura sai das
   * linhas, 1,75× a letra cada.
   */
  heightMm?: Millimeters;
  columns: number;
  fields: InfoBoxField[];
  style: { sizeMm: Millimeters; borderMm: Millimeters };
  /**
   * Extensão corrigida pelo que foi de fato armado e medido na pista
   * (B-90). Informada, é ela que vai para o campo Distância, e "Preencher
   * do desenho" não a apaga. A medida no desenho não se guarda: é lida do
   * traçado na hora.
   */
  distanciaCorrigidaM?: number;
  /**
   * Como as seções (1ª fase, 2ª fase, desempate) se arrumam: `lado`, uma
   * ao lado da outra — o quadro deitado da faixa da folha (B-103, etapa
   * 2). Ausente: uma embaixo da outra.
   */
  blocos?: 'lado';
  /**
   * Como os tempos do quadro são calculados (regras da CBH). Sem ele, o
   * croqui é anterior ao cálculo e vale a Tabela A.
   */
  tempos?: TemposDoQuadro;
}

/**
 * A: concedido e limite. ideal: com o tempo ideal. otimo: com o Tempo
 * Ótimo da CBH 2027 (concedido menos 4 s). faixa: faixa de tempo
 * (Art. 220.3). C: só o limite, que vem da extensão.
 */
export interface TemposDoQuadro {
  formato: 'A' | 'ideal' | 'otimo' | 'faixa' | 'C';
  /** O Tempo Ótimo aparece só no painel, nunca na folha. */
  otimoOculto?: boolean;
  /** Desempate ao Tempo Ótimo. Ausente: segue o formato do percurso. */
  dspOtimo?: boolean;
}

export interface HeightTable extends BaseObject {
  kind: 'heighttable';
  /**
   * Quanto a arrumação da folha encolheu o item para a pista ficar maior
   * (0,7 a 1; ausente = tamanho cheio). Os tamanhos guardados já estão
   * encolhidos; dividindo por ele volta-se ao tamanho cheio.
   */
  reduzido?: number;
  posMm: Vec2;
  /**
   * Posto à mão (arrastado ou com posição digitada): fica fora da
   * arrumação automática da folha (B-103) até "Rearrumar a folha".
   */
  livre?: true;
  /** Número de colunas de elemento (varas) exibidas. */
  elementColumns: number;
  showSpread: boolean;
  showNote: boolean;
  style: { sizeMm: Millimeters; rowHeightMm: Millimeters };
  /** Largura e altura postas pelo usuário (B-105). Ausentes: a da letra e das linhas. */
  widthMm?: Millimeters;
  heightMm?: Millimeters;
  /**
   * Ajuste feito pela arrumação da folha (B-105): a largura da coluna ou a
   * altura da faixa, para a tabela casar com o quadro. Vale só sem o
   * tamanho do usuário.
   */
  encaixe?: { widthMm?: Millimeters; heightMm?: Millimeters };
}

/**
 * Logo ou imagem na FOLHA (decisão 55): da federação, do clube, do
 * patrocinador. Como o quadro técnico, mora em milímetros de papel — não
 * cresce nem encolhe quando a escala do desenho muda.
 */
export interface Logo extends BaseObject {
  kind: 'logo';
  /**
   * Quanto a arrumação da folha encolheu o item para a pista ficar maior
   * (0,7 a 1; ausente = tamanho cheio). Os tamanhos guardados já estão
   * encolhidos; dividindo por ele volta-se ao tamanho cheio.
   */
  reduzido?: number;
  posMm: Vec2;
  /**
   * Posto à mão (arrastado ou com posição digitada): fica fora da
   * arrumação automática da folha (B-103) até "Rearrumar a folha".
   */
  livre?: true;
  widthMm: Millimeters;
  assetId: string;
  /** Proporção do arquivo: a altura sai da largura, sem deformar. */
  widthPx: number;
  heightPx: number;
}

/**
 * Caixa de texto da FOLHA (B-106): o título da prova e o que mais se
 * quiser escrever no papel. Mora em milímetros de papel, como o logo, e
 * nunca entra na arrumação automática: fica onde foi posta, e os quadros
 * se arrumam em volta dela.
 */
export interface TituloDaFolha extends BaseObject {
  kind: 'titulo';
  posMm: Vec2;
  /** Largura da caixa; o texto se alinha dentro dela. */
  widthMm: Millimeters;
  /**
   * Altura da caixa, como foi desenhada ou puxada pelo canto. Nunca menor
   * que o texto: se o texto crescer, a caixa cresce junto. Ausente = a do texto.
   */
  heightMm?: Millimeters;
  text: string;
  sizeMm: Millimeters;
  fonte: FonteDoTitulo;
  bold: boolean;
  italic: boolean;
  align: 'start' | 'middle' | 'end';
  color: string;
  /** Contorno da caixa. Ausente = sem contorno. */
  borda?: BordaDaCaixa;
  /** Cor de fundo da caixa. Ausente = transparente (o desenho aparece por trás). */
  fundo?: string;
  /**
   * Com o desempate em folha própria (B-107): a folha em que a caixa
   * aparece — a em que foi criada. Ausente = nas duas.
   */
  folha?: 'percurso' | 'desempate';
}

/**
 * `padrao` é a dos outros textos do croqui (quadros, números); as outras
 * são fontes abertas que o Arena carrega e embute no PDF (public/fonts).
 */
export type FonteDoTitulo =
  | 'padrao'
  | 'arimo' | 'tinos' | 'cousine' | 'carlito' | 'caladea'
  | 'open-sans' | 'noto-sans' | 'noto-serif' | 'source-sans-3' | 'source-serif-4'
  | 'roboto' | 'lato' | 'montserrat';

export interface BordaDaCaixa {
  estilo: 'continua' | 'tracejada' | 'pontilhada';
  espessuraMm: Millimeters;
  cor: string;
}

/* --------------------------------------------- partida e chegada */

/**
 * Linha de cronometragem. Não é obstáculo: não tem altura, não entra na
 * tabela de alturas e não recebe número de percurso — mas tem paraflancos
 * e seta, como no croqui impresso.
 */
/**
 * Vínculo da cruzada com o obstáculo que ela serve.
 *
 * A partida pertence ao primeiro obstáculo e a chegada ao último. Guardar
 * o vínculo — e não só a posição — é o que permite a cruzada ACOMPANHAR o
 * obstáculo quando ele é movido ou girado. Sem isso, mexer no obstáculo 1
 * deixava a partida para trás, desalinhada, e a regra de "nunca há volta
 * na cronometragem" se perdia silenciosamente.
 */
export interface TimingAnchor {
  obstacleId: ObjectId;
  /**
   * Distância em metros até a VARA, não até o centro: da partida à vara
   * de entrada, ou da vara de saída à chegada. Num oxer as duas coisas
   * diferem pela largura do salto.
   */
  distanceM: Meters;
}

export interface TimingLine extends BaseObject {
  kind: 'timing';
  role: 'start' | 'finish';
  /** `null` em cruzada solta, de croqui antigo ou posicionada à mão. */
  anchor: TimingAnchor | null;
  pos: Vec2;
  rotation: number;
  /** Distância entre os dois paraflancos. */
  widthM: Meters;
  label: string;
  labelVisible: boolean;
  wings: WingsAppearance;
  arrow: { visible: boolean; reversed: boolean; lengthMm: Millimeters };
  style: { dash: DashPreset; strokeMm: Millimeters; color: string };
  /** Partida ou chegada do desempate (B-92). Ausente = do percurso. */
  fase?: 'desempate';
  /**
   * Linha entre as fases de uma prova em duas fases (B-95): a chegada da 1ª
   * fase, que é a partida da 2ª (FEI Art. 222). Fica presa ao último
   * obstáculo da 1ª fase, como uma chegada, e o programa a cria e a apaga.
   */
  divisa?: true;
}

/* -------------------------------------------------- fundo e ornamentos */

export interface BackgroundImage extends BaseObject {
  kind: 'image';
  assetId: string;
  /** Canto superior esquerdo, em metros. */
  origin: Vec2;
  /** Escala resultante da calibração: metros por pixel da imagem. */
  metersPerPixel: number;
  /**
   * Dimensões em pixels, copiadas do arquivo. Ficam no objeto para que a
   * envoltória e o desenho não dependam de o asset estar carregado.
   */
  widthPx: number;
  heightPx: number;
  rotation: number;
  opacity: number;
  /** Registro da calibração feita, para poder revisar/refazer. */
  calibration: {
    pointA: Vec2;
    pointB: Vec2;
    knownDistanceM: Meters;
  } | null;
}

export type OrnamentType =
  | 'cone'
  | 'arvore'
  | 'arbusto'
  | 'vaso'
  | 'cerca'
  | 'cronometro'
  | 'seta'
  | 'entrada'
  | 'saida';

export interface Ornament extends BaseObject {
  kind: 'ornament';
  type: OrnamentType;
  pos: Vec2;
  rotation: number;
  sizeM: Meters;
  color: string;
  /** Entrada e saída: escreve "ENTRADA"/"SAÍDA" ao lado da seta. */
  showLabel?: boolean;
}

/* ------------------------------------------------------------ documento */

export type SceneObject =
  | Arena
  | Obstacle
  | TimingLine
  | CoursePath
  | TextLabel
  | MeasureLine
  | InfoBox
  | HeightTable
  | BackgroundImage
  | Ornament
  | Logo
  | TituloDaFolha;

export type ObjectKind = SceneObject['kind'];

export interface GridSettings {
  visible: boolean;
  /** 0 = automático conforme o zoom. */
  stepM: Meters;
  subdivisions: number;
  /** Passo do giro com Shift segurado, em graus. */
  angleSnapDeg: number;
}

export interface DocumentMeta {
  title: string;
  competition: string;
  venue: string;
  date: string;
  designer: string;
  technicalDelegate: string;
}

export interface Asset {
  mime: string;
  /** Data URL completa. Embutida no arquivo do projeto. */
  dataUrl: string;
  width: number;
  height: number;
  name: string;
}

export interface CourseDocument {
  schemaVersion: number;
  meta: DocumentMeta;
  page: PageSetup;
  /** Onde o ponto (0,0) do modelo cai na página, em mm. */
  originMm: Vec2;
  grid: GridSettings;
  layers: Layer[];
  objects: SceneObject[];
  assets: Record<string, Asset>;
  /**
   * De qual pista o percurso partiu (B-77). A pista em si vai copiada,
   * congelada, nos objetos: isto só registra a origem, para mostrar e, um
   * dia, oferecer atualizar.
   */
  arenaSource?: { name: string; savedAt: string };
  /** Percurso de salto (padrão) ou folha de ginástica (B-37, decisão 89). */
  kind?: 'percurso' | 'ginastica';
  /** Desempate da prova (B-92). Ausente = prova sem desempate. */
  desempate?: Desempate;
  /** Prova em duas fases (B-95). Ausente = prova de uma fase só. */
  duasFases?: DuasFases;
  /**
   * Folha de especificação dos obstáculos (B-108) no PDF e na impressão,
   * depois do croqui. Ausente = não sai.
   */
  especificacao?: boolean;
}

/**
 * Prova em duas fases (B-95, FEI Art. 222): as duas correm sem parada, e a
 * chegada da 1ª é a partida da 2ª. A numeração é contínua; o que divide as
 * fases é o último obstáculo da 1ª.
 */
export interface DuasFases {
  /** Um elemento do último obstáculo da 1ª fase (o degrau inteiro conta). */
  fimDaPrimeira: ObjectId;
}

/**
 * O desempate guarda a ordem pelos obstáculos, elemento a elemento, e não
 * pelos números: renumerar o percurso depois não desfaz a ordem.
 */
export interface Desempate {
  ordem: ObjectId[];
  /** O que sai no PDF e na impressão; sem escolha, só o percurso. */
  folha?: FolhaDesempate;
  /**
   * Obstáculos do percurso que saem da pista para o desempate: o traçado
   * do desempate pode passar por onde eles estavam. Os que ficam de fora
   * da ordem sem esta marca continuam armados, e o traçado desvia deles.
   */
  retirados?: ObjectId[];
  /** Obstáculos saltados no sentido contrário no desempate. */
  contrario?: ObjectId[];
  /** Os que trocam de tipo no desempate: vertical vira oxer, oxer vira vertical. */
  oxer?: ObjectId[];
  /**
   * Oxers que viram vertical perdendo a vara da FRENTE, porque a distância
   * para o seguinte está marcada e vale no desempate. Calculado a cada
   * edição (syncVarasDoDesempate); ausente = sai a de trás.
   */
  varaFrente?: ObjectId[];
  /**
   * Oxers marcados para virar vertical que não podem: as distâncias para o
   * anterior e para o seguinte estão marcadas e valem no desempate.
   * Calculado a cada edição.
   */
  oxerPreso?: ObjectId[];
  /**
   * A posição na ordem do desempate num círculo azul ao lado do número
   * (B-99), com o desempate à vista. Ausente = mostra.
   */
  ordemNoObstaculo?: boolean;
  /**
   * Com o desempate em folha própria (B-107): a folha que está à vista e
   * se edita na aba Impressão. Ausente = a do percurso.
   */
  folhaAtiva?: 'desempate';
  /**
   * A diagramação da folha que NÃO está à vista (B-107). A que está à vista
   * mora nos campos de sempre (origem, escala, arranjo, posição dos itens
   * de papel), e trocar de folha troca uma pela outra. Ausente = a folha do
   * desempate ainda não foi aberta: nasce igual à do percurso.
   */
  outraFolha?: DiagramacaoDaFolha;
}

/** Onde estão a pista e os itens de papel numa folha do croqui (B-107). */
export interface DiagramacaoDaFolha {
  originMm: Vec2;
  printScale: number;
  arranjo?: ArranjoDaFolha;
  /** Por item de papel: os campos de posição e tamanho (`CAMPOS_DA_FOLHA`). */
  itens: Record<ObjectId, Record<string, unknown>>;
  /** O usuário mudou a escala desta folha; sem isso, ela segue a do percurso. */
  escalaPropria?: true;
}

/**
 * O que vai para o papel quando há desempate: só o percurso (com a ordem
 * no quadro), o percurso e uma página só do desempate, ou tudo numa folha.
 */
export type FolhaDesempate = 'percurso' | 'duas' | 'uma';

/** O que se vê: o percurso, o desempate, ou os dois juntos. */
export type VistaProva = 'percurso' | 'desempate' | 'ambos';

export const SCHEMA_VERSION = 11;
