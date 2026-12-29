import { courseOrder, phaseStops } from '@core/assist/courseRide';
import { formatDistance, pathLength } from '@core/model/path';
import type { CourseDocument, InfoBox, Obstacle } from '@core/model/types';
import { useEffect, useState } from 'react';
import { useDocumentStore } from '@store/documentStore';
import { NumberField } from './NumberField';
import { fieldLabel, mostraDesempate, temDesempate, temFase2 } from '@core/library/annotations';
import { preencheFases } from '@core/library/duasFases';
import { empurraAbaixo, heightTableLayout, infoBoxLayout, parteDaFolha } from '@core/model/annotationLayout';
import { pageSize } from '@core/scale/units';
import { ordemQuadro } from '@core/library/desempate';
import { aplicaTempos, aplicaTemposDesempate, aplicaTemposFase2, desempateAoOtimo, FORMATOS_TEMPO, type FormatoTempo } from '@core/library/courseTimes';
import type { MessageKey } from '@core/i18n/messages';
import { t } from '@core/i18n/i18n';

/**
 * Valores que o desenho já conhece.
 *
 * Distância é a do traçado desenhado (§19), obstáculos é a contagem de
 * números lançados, e esforços conta cada elemento — a combinação 8ABC é
 * um obstáculo e três esforços. São exatamente os três campos que dão
 * erro quando digitados à mão e depois o percurso muda.
 *
 * Preenche só o que sabe, e só quando pedido: o §44 proíbe validação
 * esportiva, e sobrescrever o que o desenhador digitou seria pior que
 * deixar em branco.
 */
function doDesenho(doc: CourseDocument, corrigidaM?: number): Record<string, string> {
  const obstaculos = doc.objects.filter((o): o is Obstacle => o.kind === 'obstacle');
  const degraus = courseOrder(obstaculos);
  const elementos = degraus.reduce((n, d) => n + d.elements.length, 0);
  const maior = extensaoDesenho(doc);

  const out: Record<string, string> = {
    obstaculos: String(degraus.length),
    esforcos: String(elementos),
  };
  // A extensão corrigida na pista vale mais que a medida no desenho (B-90).
  if (corrigidaM != null) out.distancia = metros(corrigidaM);
  else if (maior > 0) out.distancia = metros(maior);

  // Desempate (B-92): a ordem e o comprimento do traçado do desempate.
  const desempate = phaseStops(doc, 'desempate');
  if (desempate.length > 0) out.dspOrdem = ordemQuadro(doc);
  const tracado = doc.objects.find((o) => o.kind === 'path' && o.fase === 'desempate');
  if (tracado?.kind === 'path') out.dspDistancia = metros(pathLength(tracado));
  return out;
}

/** Comprimento do maior traçado do percurso: a extensão medida no desenho. */
function extensaoDesenho(doc: CourseDocument): number {
  return doc.objects.reduce((m, p) => Math.max(m, p.kind === 'path' && !p.fase ? pathLength(p) : 0), 0);
}

const metros = (m: number) => `${formatDistance(m, 0)} m`;

/** Algum quadro ou tabela passa da margem de baixo da folha. */
function saiDaFolha(doc: CourseDocument): boolean {
  const limite = pageSize(doc.page).heightMm - doc.page.marginsMm.bottom + 0.5;
  const obstaculos = doc.objects.filter((x): x is Obstacle => x.kind === 'obstacle');
  return doc.objects.some((o) =>
    o.kind === 'infobox'
      ? o.posMm.y + infoBoxLayout(o, parteDaFolha(doc)).heightMm > limite
      : o.kind === 'heighttable' && o.posMm.y + heightTableLayout(o, obstaculos).heightMm > limite,
  );
}

export function InfoBoxPanel({ box }: { box: InfoBox }) {
  const { doc, apply } = useDocumentStore();
  const travado = box.locked;

  const edita = (rotulo: string, recipe: (b: InfoBox) => void, mergeKey?: string) =>
    apply(
      rotulo,
      (d) => {
        const alvo = d.objects.find((o) => o.id === box.id);
        if (alvo?.kind === 'infobox') recipe(alvo);
      },
      mergeKey,
    );

  const preencher = () => {
    const valores = doDesenho(doc, box.distanciaCorrigidaM);
    apply(t('quadrop.preencher'), (d) => {
      const b = d.objects.find((o) => o.id === box.id);
      if (b?.kind !== 'infobox') return;
      for (const campo of b.fields) {
        const v = valores[campo.id];
        if (v != null) campo.value = v;
      }
      aplicaTempos(b);
      aplicaTemposDesempate(b);
      // Duas fases (B-95): a distância de cima é a da 1ª, e a 2ª tem a sua.
      if (d.duasFases && temFase2(b)) preencheFases(d, b);
    });
  };

  // Arrumado pela folha (B-103): é ela que deita ou levanta o quadro.
  const arrumado = doc.page.arranjo != null && !box.livre && !box.locked;
  const desempate = temDesempate(box);
  const ligaDesempate = (liga: boolean) => {
    const valores = doDesenho(doc, box.distanciaCorrigidaM);
    apply(t('dsp.noQuadro'), (d) => {
      const b = d.objects.find((o) => o.id === box.id);
      if (b?.kind !== 'infobox') return;
      const antes = infoBoxLayout(b).heightMm;
      mostraDesempate(b, liga);
      empurraAbaixo(d, b, antes, infoBoxLayout(b).heightMm);
      if (!liga) return;
      for (const id of ['dspOrdem', 'dspDistancia']) {
        const campo = b.fields.find((f) => f.id === id);
        if (campo && valores[id] != null) campo.value = valores[id]!;
      }
      // Começa com a velocidade do percurso; o desenhador troca se for outra.
      const vel = b.fields.find((f) => f.id === 'dspVelocidade');
      if (vel && vel.value.trim() === '') vel.value = b.fields.find((f) => f.id === 'velocidade')?.value ?? '';
      aplicaTemposDesempate(b);
    });
  };

  // A ordem do desempate vem do desenho (syncQuadroDesempate): não se digita.
  const automatico = (id: string) => id === 'dspOrdem';
  const linha = (campo: InfoBox['fields'][number], i: number) => (
    <div className="field-row" key={campo.id}>
      <input
        type="checkbox"
        checked={campo.enabled}
        disabled={travado}
        title={campo.enabled ? t('quadrop.esconder') : t('quadrop.mostrar')}
        onChange={(e) =>
          edita('Campo do quadro', (b) => {
            const liga = e.target.checked;
            b.fields[i]!.enabled = liga;
            // Desligar o Tempo Ótimo aqui é o mesmo que ocultá-lo: senão o
            // próximo cálculo o poria de volta na folha.
            const otimoEmUso =
              (campo.id === 'otimo' && b.tempos?.formato === 'otimo') ||
              (campo.id === 'dspOtimo' && desempateAoOtimo(b.tempos));
            if (otimoEmUso) ocultaOtimo(b, !liga);
          })
        }
      />
      <span className="field-label" title={fieldLabel(campo)}>
        {fieldLabel(campo)}
      </span>
      <input
        type="text"
        value={campo.value}
        disabled={travado || !campo.enabled}
        readOnly={automatico(campo.id)}
        title={automatico(campo.id) ? t('dsp.ordemAutomatica') : undefined}
        onChange={(e) =>
          edita(
            'Valor do quadro',
            (b) => {
              b.fields[i]!.value = e.target.value;
              // Os tempos acompanham a distância e a velocidade.
              if (campo.id === 'distancia' || campo.id === 'velocidade') aplicaTempos(b);
              if (['velocidade', 'dspDistancia', 'dspVelocidade'].includes(campo.id)) aplicaTemposDesempate(b);
              if (['velocidade', 'f2Tabela', 'f2Distancia', 'f2Velocidade'].includes(campo.id)) aplicaTemposFase2(b);
            },
            `inf-${box.id}-${campo.id}`,
          )
        }
      />
    </div>
  );

  return (
    <>
      <div className="row-buttons">
        <button
          disabled={travado}
          title={t('quadrop.preencherDica')}
          onClick={preencher}
        >
          {t('quadrop.preencher')}
        </button>
      </div>

      {doc.duasFases && temFase2(box) ? (
        <p className="note">{t('df.semCorrigida')}</p>
      ) : (
        <Extensao box={box} medidaM={extensaoDesenho(doc)} obstaculos={courseOrder(doc.objects.filter((o): o is Obstacle => o.kind === 'obstacle')).length} travado={travado} edita={edita} />
      )}

      <Tempos box={box} travado={travado} edita={edita} />

      <label className="check">
        <input
          type="checkbox"
          checked={desempate}
          disabled={travado}
          onChange={(e) => ligaDesempate(e.target.checked)}
        />
        {t('dsp.noQuadro')}
      </label>
      {desempate && <p className="note dim">{t('dsp.noQuadroNota')}</p>}
      {saiDaFolha(doc) && <p className="state warn">{t('dsp.naoCabe')}</p>}

      <h3>{t('quadrop.campos')}</h3>
      <div className="leg-list">
        {box.fields.map((campo, i) => (campo.id.startsWith('dsp') || campo.id.startsWith('f2') ? null : linha(campo, i)))}
      </div>
      {temFase2(box) && (
        <>
          <h4>{t('tim.fase2')}</h4>
          <div className="leg-list">
            {box.fields.map((campo, i) => (campo.id.startsWith('f2') ? linha(campo, i) : null))}
          </div>
          <p className="note dim">{t('df.f2Nota')}</p>
        </>
      )}
      {box.fields.some((f) => f.id.startsWith('dsp')) && (
        <>
          <h4>{t('dsp.titulo')}</h4>
          <div className="leg-list">
            {box.fields.map((campo, i) => (campo.id.startsWith('dsp') ? linha(campo, i) : null))}
          </div>
        </>
      )}

      <h3>{t('quadrop.aparencia')}</h3>
      <NumberField
        label={t('campo.largura')}
        unit="mm"
        value={box.widthMm}
        decimals={0}
        step={2}
        min={30}
        max={280}
        disabled={travado}
        onCommit={(v) => edita('Largura do quadro', (b) => { b.widthMm = v; })}
      />
      <NumberField
        label={t('campo.altura')}
        unit="mm"
        value={Math.round(infoBoxLayout(box, parteDaFolha(doc)).heightMm * 10) / 10}
        decimals={0}
        step={2}
        min={10}
        max={280}
        disabled={travado}
        onCommit={(v) => edita(t('quadrop.altura'), (b) => { b.heightMm = v; })}
      />
      {box.heightMm != null ? (
        <div className="row-buttons">
          <button
            disabled={travado}
            title={t('quadrop.alturaAutoDica')}
            onClick={() => edita(t('quadrop.alturaAuto'), (b) => { delete b.heightMm; })}
          >
            {t('quadrop.alturaAuto')}
          </button>
        </div>
      ) : null}
      <NumberField
        label={t('quadrop.colunas')}
        value={box.columns}
        decimals={0}
        step={1}
        min={1}
        max={4}
        disabled={travado}
        onCommit={(v) => edita('Colunas do quadro', (b) => { b.columns = Math.round(v); })}
      />
      {temSecoes(box) && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={box.blocos === 'lado'}
              disabled={travado || arrumado}
              onChange={(e) =>
                edita(t('quadrop.blocosLado'), (b) => {
                  if (e.target.checked) b.blocos = 'lado';
                  else delete b.blocos;
                })
              }
            />
            {t('quadrop.blocosLado')}
          </label>
          <p className="note">{t(arrumado ? 'quadrop.blocosAuto' : 'quadrop.blocosDica')}</p>
        </>
      )}
      <NumberField
        label={t('campo.letra')}
        unit="mm"
        value={box.style.sizeMm}
        decimals={1}
        step={0.2}
        min={1.5}
        max={10}
        disabled={travado}
        onCommit={(v) => edita('Letra do quadro', (b) => { b.style.sizeMm = v; })}
      />
      <p className="note dim">
        {t('quadrop.nota')}
      </p>
    </>
  );
}

/**
 * Extensão do percurso (B-90): a medida no desenho ao lado da corrigida
 * pelo que foi armado e medido na pista. Informar a corrigida já põe o
 * valor no campo Distância; apagá-la volta para a medida no desenho.
 */
function Extensao({
  box,
  medidaM,
  obstaculos,
  travado,
  edita,
}: {
  box: InfoBox;
  medidaM: number;
  obstaculos: number;
  travado: boolean;
  edita: (rotulo: string, recipe: (b: InfoBox) => void) => void;
}) {
  const corrigida = box.distanciaCorrigidaM;
  const [texto, setTexto] = useState(corrigida != null ? formatDistance(corrigida, 0) : '');
  useEffect(() => setTexto(corrigida != null ? formatDistance(corrigida, 0) : ''), [corrigida]);

  const confirma = () => {
    const limpo = texto.trim().replace(',', '.');
    const valor = limpo === '' ? undefined : Number(limpo);
    if (valor != null && (!Number.isFinite(valor) || valor <= 0)) {
      setTexto(corrigida != null ? formatDistance(corrigida, 0) : '');
      return;
    }
    if (valor === corrigida) return;
    edita(valor == null ? 'Tirar a extensão corrigida' : 'Extensão corrigida', (b) => {
      if (valor == null) delete b.distanciaCorrigidaM;
      else b.distanciaCorrigidaM = valor;
      const campo = b.fields.find((f) => f.id === 'distancia');
      if (!campo) return;
      if (valor != null) campo.value = metros(valor);
      else if (medidaM > 0) campo.value = metros(medidaM);
      aplicaTempos(b);
    });
  };

  const diferenca = corrigida != null && medidaM > 0 ? corrigida - medidaM : null;
  // Art. 241.2.4 (FEI e CBH): a extensão não passa de 60 m por obstáculo.
  // Só informa: quem confirma é a trena de roda na pista.
  const maxima = obstaculos * 60;
  const vale = corrigida ?? medidaM;
  return (
    <>
      <h3>{t('quadrop.extensao')}</h3>
      <div className="extensao">
        <p className="field">
          <span>{t('quadrop.noDesenho')}</span>
          <strong>{medidaM > 0 ? metros(medidaM) : '—'}</strong>
        </p>
        <label className="field">
          <span>{t('quadrop.corrigida')}</span>
          <span className="input-unit">
            <input
              type="text"
              inputMode="decimal"
              placeholder="—"
              value={texto}
              disabled={travado}
              onChange={(e) => setTexto(e.target.value)}
              onBlur={confirma}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
            />
            <em>m</em>
          </span>
        </label>
        {maxima > 0 && (
          <p className="field" title={t('quadrop.maxima', { n: obstaculos, d: formatDistance(maxima, 0) })}>
            <span>{t('quadrop.maximaRotulo')}</span>
            <strong>{metros(maxima)}</strong>
          </p>
        )}
        {maxima > 0 && vale > maxima && (
          <p className="state warn">{t('quadrop.maximaPassou', { n: obstaculos, d: formatDistance(maxima, 0) })}</p>
        )}
        {diferenca != null && (
          <p className="note">
            {t('quadrop.diferenca', {
              d: `${diferenca > 0 ? '+' : diferenca < 0 ? '−' : ''}${formatDistance(Math.abs(diferenca), 0)}`,
            })}
          </p>
        )}
        {corrigida == null && (
          <p className="note dim">{t('quadrop.corrigidaNota')}</p>
        )}
      </div>
    </>
  );
}

const ROTULO_FORMATO: Record<FormatoTempo, MessageKey> = {
  A: 'quadrop.fmtA',
  ideal: 'quadrop.fmtIdeal',
  otimo: 'quadrop.fmtOtimo',
  faixa: 'quadrop.fmtFaixa',
  C: 'quadrop.fmtC',
};

/** Tira o Tempo Ótimo da folha (ou devolve), no percurso e no desempate. */
function ocultaOtimo(b: InfoBox, oculto: boolean): void {
  const cfg = { ...(b.tempos ?? { formato: 'A' as const }) };
  if (oculto) cfg.otimoOculto = true;
  else delete cfg.otimoOculto;
  b.tempos = cfg;
  aplicaTempos(b);
  if (temDesempate(b)) aplicaTemposDesempate(b);
}

/**
 * Tempos do quadro (B-25), pelas regras da CBH, como a calculadora do
 * SAPH. Escolher o formato já calcula; depois, mudar a distância ou a
 * velocidade recalcula sozinho.
 */
function Tempos({
  box,
  travado,
  edita,
}: {
  box: InfoBox;
  travado: boolean;
  edita: (rotulo: string, recipe: (b: InfoBox) => void) => void;
}) {
  const formato = box.tempos?.formato ?? 'A';
  const [falhou, setFalhou] = useState(false);

  const calcula = (f: FormatoTempo) => {
    // Sem distância ou velocidade não há o que gravar: só avisa.
    const teste = structuredClone(box);
    teste.tempos = { ...teste.tempos, formato: f };
    const ok = aplicaTempos(teste);
    setFalhou(!ok);
    edita(t('quadrop.calcular'), (b) => {
      b.tempos = { ...b.tempos, formato: f };
      aplicaTempos(b);
      if (temDesempate(b)) aplicaTemposDesempate(b);
      if (temFase2(b)) aplicaTemposFase2(b);
    });
  };

  const comDesempate = temDesempate(box);
  const dspOtimo = comDesempate && desempateAoOtimo(box.tempos);
  const valor = (id: string) => box.fields.find((f) => f.id === id)?.value || '—';

  return (
    <>
      <h3>{t('quadrop.tempos')}</h3>
      <label className="field">
        <span>{t('quadrop.formato')}</span>
        <select
          value={formato}
          disabled={travado}
          onChange={(e) => calcula(e.target.value as FormatoTempo)}
        >
          {FORMATOS_TEMPO.map((f) => (
            <option key={f} value={f}>
              {t(ROTULO_FORMATO[f])}
            </option>
          ))}
        </select>
      </label>
      {comDesempate && formato !== 'C' && (
        <label className="check">
          <input
            type="checkbox"
            checked={dspOtimo}
            disabled={travado}
            onChange={(e) =>
              edita(t('quadrop.dspOtimo'), (b) => {
                b.tempos = { ...(b.tempos ?? { formato: 'A' }), dspOtimo: e.target.checked };
                aplicaTemposDesempate(b);
              })
            }
          />
          {t('quadrop.dspOtimo')}
        </label>
      )}
      {(formato === 'otimo' || dspOtimo) && (
        <>
          <label className="check" title={t('quadrop.otimoOcultoDica')}>
            <input
              type="checkbox"
              checked={box.tempos?.otimoOculto === true}
              disabled={travado}
              onChange={(e) => edita(t('quadrop.otimoOculto'), (b) => ocultaOtimo(b, e.target.checked))}
            />
            {t('quadrop.otimoOculto')}
          </label>
          {box.tempos?.otimoOculto && formato === 'otimo' && (
            <p className="field">
              <span>{t('quadro.otimo')}</span>
              <strong>{valor('otimo')}</strong>
            </p>
          )}
          {box.tempos?.otimoOculto && dspOtimo && (
            <p className="field">
              <span>{t('quadrop.otimoDoDesempate')}</span>
              <strong>{valor('dspOtimo')}</strong>
            </p>
          )}
        </>
      )}
      <div className="row-buttons">
        <button disabled={travado} onClick={() => calcula(formato)}>
          {t('quadrop.calcular')}
        </button>
      </div>
      <p className={falhou ? 'note' : 'note dim'}>
        {falhou ? t('quadrop.semTempos') : t('quadrop.temposNota')}
      </p>
    </>
  );
}

/** O quadro tem seções (1ª e 2ª fase, desempate) para pôr lado a lado. */
const temSecoes = (box: InfoBox) => infoBoxLayout(box).secoes.length > 0;
