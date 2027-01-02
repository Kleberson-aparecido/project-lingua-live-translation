'use strict';

(function () {
  const engine = window.BifurcaEngine;
  const $ = id => document.getElementById(id);
  const els = {
    example: $('exampleSelect'),
    from: $('fromInput'),
    to: $('toInput'),
    entity: $('entitySelect'),
    goal: $('goalInput'),
    average: $('averageInput'),
    file: $('fileInput'),
    events: $('eventsInput'),
    corrections: $('correctionsInput'),
    error: $('errorBox'),
    meta: $('resultMeta'),
    kpis: $('kpiGrid'),
    decisions: $('decisionList'),
    insight: $('insightBox'),
    entityReport: $('entityReport'),
    typeReport: $('typeReport'),
    monthReport: $('monthReport'),
    trail: $('impactTrail'),
    timeline: $('timelineTable')
  };
  let lastResult = null;

  const EXAMPLES = {
    delivery: {
      from: '2027-01-01',
      to: '2027-01-31',
      goal: 800,
      average: 130,
      events: [
        { id: 'ped-001', entity: 'Loja Centro', type: 'pedido delivery', factDate: '2027-01-03', recordedAt: '2027-01-03T19:20:00-03:00', value: 120, quantity: 2, status: 'entregue', description: 'Dois combos' },
        { id: 'ped-002', entity: 'Loja Centro', type: 'pedido delivery', factDate: '2027-01-05', recordedAt: '2027-01-05T21:05:00-03:00', value: 180, quantity: 3, status: 'entregue', description: 'Pedido lançado com valor duplicado' },
        { id: 'ped-003', entity: 'Loja Norte', type: 'pedido balcão', factDate: '2027-01-08', recordedAt: '2027-01-08T12:10:00-03:00', value: 75, quantity: 1, status: 'entregue', description: 'Almoço' },
        { id: 'ped-004', entity: 'Loja Centro', type: 'pedido delivery', factDate: '2027-01-12', recordedAt: '2027-01-12T20:40:00-03:00', value: 210, quantity: 4, status: 'entregue', description: 'Pedido família' },
        { id: 'ped-005', entity: 'Loja Norte', type: 'pedido delivery', factDate: '2027-01-15', recordedAt: '2027-01-15T22:00:00-03:00', value: 160, quantity: 2, status: 'entregue', description: 'Cliente cancelou depois do fechamento' },
        { id: 'ped-006', entity: 'Loja Norte', type: 'pedido balcão', factDate: '2027-01-20', recordedAt: '2027-01-20T13:30:00-03:00', value: 95, quantity: 1, status: 'entregue', description: 'Pedido simples' },
        { id: 'ped-007', entity: 'Loja Centro', type: 'pedido delivery', factDate: '2026-12-31', recordedAt: '2027-01-02T09:00:00-03:00', value: 140, quantity: 2, status: 'entregue', description: 'Data do fato digitada errada' }
      ],
      corrections: [
        { id: 'cor-001', targetId: 'ped-002', recordedAt: '2027-01-22T10:00:00-03:00', reason: 'Conferência do caixa: valor estava duplicado.', patch: { value: 90 } },
        { id: 'cor-002', targetId: 'ped-005', recordedAt: '2027-01-23T09:15:00-03:00', reason: 'Cancelamento confirmado pela plataforma.', patch: { status: 'cancelado' } },
        { id: 'cor-003', targetId: 'ped-007', recordedAt: '2027-01-24T11:30:00-03:00', reason: 'Pedido foi feito em 1º de janeiro, não em 31 de dezembro.', patch: { factDate: '2027-01-01' } },
        { id: 'cor-004', targetId: 'ped-003', recordedAt: '2027-01-25T08:00:00-03:00', reason: 'Valor conferido e mantido.', patch: { value: 75 } }
      ]
    },
    payroll: {
      from: '2027-01-01',
      to: '2027-01-31',
      goal: 1500,
      average: 260,
      events: [
        { id: 'fol-001', entity: 'Equipe A', type: 'hora extra', factDate: '2027-01-06', recordedAt: '2027-01-07T08:00:00-03:00', value: 320, quantity: 8, status: 'aprovado', description: 'Horas extras da semana' },
        { id: 'fol-002', entity: 'Equipe B', type: 'hora extra', factDate: '2027-01-10', recordedAt: '2027-01-11T08:00:00-03:00', value: 480, quantity: 12, status: 'aprovado', description: 'Plantão lançado a maior' },
        { id: 'est-001', entity: 'Estoque Central', type: 'entrada de estoque', factDate: '2027-01-12', recordedAt: '2027-01-12T15:00:00-03:00', value: 600, quantity: 60, status: 'conferido', description: 'Caixas recebidas' },
        { id: 'est-002', entity: 'Estoque Central', type: 'saída de estoque', factDate: '2027-01-18', recordedAt: '2027-01-18T17:00:00-03:00', value: -180, quantity: -18, status: 'conferido', description: 'Transferência para loja' },
        { id: 'fol-003', entity: 'Equipe A', type: 'adicional noturno', factDate: '2027-01-21', recordedAt: '2027-01-22T08:00:00-03:00', value: 210, quantity: 6, status: 'aprovado', description: 'Turno da noite' },
        { id: 'est-003', entity: 'Estoque Central', type: 'entrada de estoque', factDate: '2026-12-30', recordedAt: '2027-01-03T09:00:00-03:00', value: 240, quantity: 24, status: 'conferido', description: 'Entrada com data do fato errada' }
      ],
      corrections: [
        { id: 'cor-f01', targetId: 'fol-002', recordedAt: '2027-01-26T09:00:00-03:00', reason: 'Ponto conferido: foram 8 horas, não 12.', patch: { value: 320, quantity: 8 } },
        { id: 'cor-f02', targetId: 'est-001', recordedAt: '2027-01-27T10:00:00-03:00', reason: 'Inventário encontrou 54 caixas, não 60.', patch: { value: 540, quantity: 54 } },
        { id: 'cor-f03', targetId: 'est-003', recordedAt: '2027-01-28T11:00:00-03:00', reason: 'Nota fiscal mostra recebimento em janeiro.', patch: { factDate: '2027-01-02' } }
      ]
    }
  };

  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function signedMoney(value) {
    if (value === 0) return money.format(0);
    return `${value > 0 ? '+' : '−'} ${money.format(Math.abs(value))}`;
  }

  function signedNumber(value) {
    if (value === 0) return '0';
    return `${value > 0 ? '+' : '−'}${number.format(Math.abs(value))}`;
  }

  function deltaClass(value) {
    return value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral';
  }

  function formatField(field, value) {
    if (field === 'value') return money.format(value);
    if (field === 'quantity') return number.format(value);
    if (field === 'factDate') return value.split('-').reverse().join('/');
    return String(value);
  }

  const FIELD_LABELS = {
    entity: 'entidade', type: 'tipo', factDate: 'data do fato', value: 'valor',
    quantity: 'quantidade', status: 'status', description: 'descrição'
  };

  function loadExample(name) {
    const example = EXAMPLES[name];
    els.from.value = example.from;
    els.to.value = example.to;
    els.goal.value = example.goal;
    els.average.value = example.average;
    els.events.value = JSON.stringify(example.events, null, 2);
    els.corrections.value = JSON.stringify(example.corrections, null, 2);
    els.entity.value = '';
    analyze();
  }

  function parseEditor(text, label) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error(`${label}: JSON inválido — ${error.message}`);
    }
    if (!Array.isArray(parsed)) throw new Error(`${label}: deve ser uma lista JSON entre colchetes.`);
    return parsed;
  }

  function refreshEntities(events, corrections) {
    const selected = els.entity.value;
    const names = new Set(events.map(event => event.entity).filter(Boolean));
    corrections.forEach(correction => {
      if (correction.patch && correction.patch.entity) names.add(correction.patch.entity);
    });
    els.entity.replaceChildren(el('option', '', 'Todas'));
    els.entity.firstChild.value = '';
    [...names].sort((a, b) => a.localeCompare(b, 'pt-BR')).forEach(name => {
      const option = el('option', '', name);
      option.value = name;
      els.entity.append(option);
    });
    els.entity.value = names.has(selected) ? selected : '';
  }

  function decisionRules() {
    const rules = [];
    const goal = Number(els.goal.value);
    const average = Number(els.average.value);
    if (Number.isFinite(goal) && els.goal.value !== '') {
      rules.push({
        id: 'meta-total', label: 'Meta de total do período', metric: 'total', operator: '>=', threshold: goal,
        trueLabel: 'Meta batida', falseLabel: 'Meta não batida'
      });
    }
    if (Number.isFinite(average) && els.average.value !== '') {
      rules.push({
        id: 'media-minima', label: 'Média mínima por evento válido', metric: 'average', operator: '>=', threshold: average,
        trueLabel: 'Média saudável', falseLabel: 'Média abaixo do mínimo'
      });
    }
    rules.push({
      id: 'volume-minimo', label: 'Volume mínimo de eventos válidos', metric: 'count', operator: '>=', threshold: 5,
      trueLabel: 'Volume suficiente', falseLabel: 'Volume insuficiente'
    });
    return rules;
  }

  function renderKpis(result) {
    const cards = [
      ['Total original', money.format(result.original.summary.total), `corrigido: ${money.format(result.corrected.summary.total)}`, result.delta.total, signedMoney(result.delta.total)],
      ['Eventos válidos', number.format(result.original.summary.count), `corrigido: ${number.format(result.corrected.summary.count)} · cancelados: ${result.corrected.summary.cancelledCount}`, result.delta.count, signedNumber(result.delta.count)],
      ['Média original', money.format(result.original.summary.average), `corrigida: ${money.format(result.corrected.summary.average)}`, result.delta.average, signedMoney(result.delta.average)],
      ['Quantidade original', number.format(result.original.summary.quantity), `corrigida: ${number.format(result.corrected.summary.quantity)}`, result.delta.quantity, signedNumber(result.delta.quantity)]
    ];
    els.kpis.replaceChildren(...cards.map(([label, value, detail, delta, deltaText]) => {
      const card = el('article', 'kpi');
      card.append(el('span', '', label), el('strong', '', value), el('small', '', detail));
      const deltaNode = el('small', deltaClass(delta), `Δ ${deltaText}`);
      card.append(deltaNode);
      return card;
    }));
  }

  function renderDecisions(result) {
    if (!result.decisions.length) {
      els.decisions.replaceChildren(el('p', 'muted', 'Nenhuma regra de decisão configurada.'));
      return;
    }
    els.decisions.replaceChildren(...result.decisions.map(decision => {
      const card = el('article', `decision${decision.changed ? ' changed' : ''}`);
      const head = el('div', 'decision-head');
      head.append(
        el('strong', '', decision.label),
        el('span', `pill${decision.changed ? ' changed' : ''}`, decision.changed ? 'mudou' : 'não mudou')
      );
      const formatActual = decision.metric === 'count' ? number.format : value => money.format(value);
      card.append(
        head,
        el('p', '', `Original: ${decision.originalOutcome} (${formatActual(decision.originalActual)}). Corrigido: ${decision.outcome} (${formatActual(decision.actual)}). Regra: ${decision.operator} ${formatActual(decision.threshold)}.`)
      );
      return card;
    }));
  }

  function renderInsight(result) {
    const changedDecisions = result.decisions.filter(decision => decision.changed);
    const impactful = result.impactTrail.filter(item => item.hasImpact);
    const noImpact = result.impactTrail.length - impactful.length;
    const paragraphs = [];
    if (result.delta.total === 0 && changedDecisions.length === 0) {
      paragraphs.push('As correções não alteraram o total nem as decisões no filtro atual. Isso também é resultado: a bifurcação foi testada e o relatório se manteve.');
    } else {
      paragraphs.push(`O total muda ${signedMoney(result.delta.total)}: de ${money.format(result.original.summary.total)} para ${money.format(result.corrected.summary.total)}.`);
    }
    paragraphs.push(`${impactful.length} correção(ões) tiveram impacto mensurável${noImpact ? ` e ${noImpact} foi(ram) registrada(s) sem impacto no filtro atual` : ''}.`);
    if (changedDecisions.length) {
      paragraphs.push(`Decisão(ões) que viram: ${changedDecisions.map(d => `${d.label} (${d.originalOutcome} → ${d.outcome})`).join('; ')}.`);
    }
    els.insight.replaceChildren(...paragraphs.map(text => el('p', '', text)));
  }

  function makeTable(headers, rows) {
    const table = el('table');
    const thead = el('thead');
    const headRow = el('tr');
    headers.forEach(header => headRow.append(el('th', '', header)));
    thead.append(headRow);
    const tbody = el('tbody');
    if (!rows.length) {
      const row = el('tr');
      const cell = el('td', 'muted', 'Nenhum evento neste recorte.');
      cell.colSpan = headers.length;
      row.append(cell);
      tbody.append(row);
    }
    rows.forEach(cells => {
      const row = el('tr', cells.rowClass || '');
      cells.values.forEach(value => {
        const cell = el('td');
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
        row.append(cell);
      });
      tbody.append(row);
    });
    table.append(thead, tbody);
    return table;
  }

  function renderGroupReport(container, groups) {
    const rows = groups.map(group => ({
      values: [
        group.key,
        `${group.original.count} → ${group.corrected.count}`,
        `${money.format(group.original.total)} → ${money.format(group.corrected.total)}`,
        signedMoney(group.delta.total),
        `${money.format(group.original.average)} → ${money.format(group.corrected.average)}`
      ]
    }));
    container.replaceChildren(makeTable(['Grupo', 'Eventos', 'Total original → corrigido', 'Δ total', 'Média original → corrigida'], rows));
  }

  function renderTrail(result) {
    if (!result.impactTrail.length) {
      els.trail.replaceChildren(el('p', 'muted', 'Nenhuma correção cadastrada. Adicione uma correção para ver a bifurcação.'));
      return;
    }
    els.trail.replaceChildren(...result.impactTrail.map(item => {
      const card = el('article', 'trail-card');
      const title = el('div', 'trail-title');
      title.append(
        el('strong', '', `${item.correctionId} → ${item.targetId}`),
        el('span', 'trail-meta', `registrada em ${item.recordedAt.replace('T', ' ')}`),
        el('span', 'tag', item.hasImpact ? 'com impacto' : 'sem impacto no filtro')
      );
      card.append(title);
      if (item.reason) card.append(el('p', '', item.reason));
      const changes = el('div', 'field-changes');
      if (!item.changedFields.length) {
        changes.append(el('span', '', 'Nenhum campo mudou de valor.'));
      } else {
        item.changedFields.forEach(field => {
          changes.append(el('span', '', `${FIELD_LABELS[field]}: ${formatField(field, item.before[field])} → ${formatField(field, item.after[field])}`));
        });
      }
      card.append(changes);
      card.append(el('p', '', `Efeito acumulado até aqui: total ${money.format(item.summaryBefore.total)} → ${money.format(item.summaryAfter.total)} (Δ ${signedMoney(item.delta.total)}); eventos ${item.summaryBefore.count} → ${item.summaryAfter.count}; média ${money.format(item.summaryBefore.average)} → ${money.format(item.summaryAfter.average)}.`));
      if (item.changedDecisions.length) {
        card.append(el('p', '', `Decisão que vira nesta correção: ${item.changedDecisions.map(d => `${d.label}: ${d.before} → ${d.after}`).join('; ')}.`));
      }
      return card;
    }));
  }

  function changedCell(original, corrected, field) {
    if (original[field] === corrected[field]) return formatField(field, corrected[field]);
    const wrap = el('span');
    wrap.append(
      el('span', 'before', formatField(field, original[field])),
      el('span', 'arrow', ' → '),
      el('strong', '', formatField(field, corrected[field]))
    );
    return wrap;
  }

  function renderTimeline(result) {
    const rows = result.eventComparison.map(item => ({
      rowClass: item.changedFields.length ? 'corrected-row' : '',
      values: [
        item.id,
        changedCell(item.original, item.corrected, 'factDate'),
        item.corrected.recordedAt.replace('T', ' '),
        changedCell(item.original, item.corrected, 'entity'),
        changedCell(item.original, item.corrected, 'type'),
        changedCell(item.original, item.corrected, 'value'),
        changedCell(item.original, item.corrected, 'quantity'),
        changedCell(item.original, item.corrected, 'status'),
        item.changedFields.length ? item.changedFields.map(field => FIELD_LABELS[field]).join(', ') : '—',
        `${item.includedOriginal ? 'sim' : 'não'} → ${item.includedCorrected ? 'sim' : 'não'}`
      ]
    }));
    els.timeline.replaceChildren(makeTable(
      ['ID', 'Data do fato', 'Registro original', 'Entidade', 'Tipo', 'Valor', 'Qtd.', 'Status', 'Campos corrigidos', 'No filtro'],
      rows
    ));
  }

  function analyze() {
    try {
      const events = parseEditor(els.events.value, 'Eventos');
      const corrections = parseEditor(els.corrections.value, 'Correções');
      refreshEntities(events, corrections);
      const result = engine.compare(events, corrections, {
        from: els.from.value || undefined,
        to: els.to.value || undefined,
        entity: els.entity.value || undefined,
        decisionRules: decisionRules()
      });
      lastResult = result;
      els.error.hidden = true;
      els.error.textContent = '';
      const period = els.from.value || els.to.value
        ? `${els.from.value || 'início'} até ${els.to.value || 'fim'}`
        : 'todo o período';
      els.meta.textContent = `${events.length} evento(s), ${corrections.length} correção(ões), recorte: ${period}${els.entity.value ? ` · ${els.entity.value}` : ''}.`;
      renderKpis(result);
      renderDecisions(result);
      renderInsight(result);
      renderGroupReport(els.entityReport, result.byEntity);
      renderGroupReport(els.typeReport, result.byType);
      renderGroupReport(els.monthReport, result.byMonth);
      renderTrail(result);
      renderTimeline(result);
    } catch (error) {
      lastResult = null;
      els.error.hidden = false;
      els.error.textContent = `Não deu para comparar:\n${error.message}`;
    }
  }

  function exportReport() {
    if (!lastResult) analyze();
    if (!lastResult) return;
    const payload = {
      projeto: 'BIFURCA',
      geradoEm: new Date().toISOString(),
      filtros: lastResult.filters,
      original: lastResult.original.summary,
      corrigido: lastResult.corrected.summary,
      delta: lastResult.delta,
      decisoes: lastResult.decisions,
      porEntidade: lastResult.byEntity,
      porTipo: lastResult.byType,
      porMes: lastResult.byMonth,
      trilhaDeImpacto: lastResult.impactTrail
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bifurca-relatorio.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  els.example.addEventListener('change', () => loadExample(els.example.value));
  $('analyzeBtn').addEventListener('click', analyze);
  $('exportBtn').addEventListener('click', exportReport);
  [els.from, els.to, els.entity, els.goal, els.average].forEach(control => {
    control.addEventListener('change', analyze);
  });
  els.file.addEventListener('change', async () => {
    const file = els.file.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const dataset = engine.parseDataset(text);
      const errors = engine.validateDataset(dataset.events, dataset.corrections);
      if (errors.length) throw new Error(errors.join('\n'));
      els.events.value = JSON.stringify(dataset.events, null, 2);
      els.corrections.value = JSON.stringify(dataset.corrections, null, 2);
      const dates = dataset.events.map(event => event.factDate).sort();
      els.from.value = dates[0] || '';
      els.to.value = dates[dates.length - 1] || '';
      els.entity.value = '';
      analyze();
    } catch (error) {
      els.error.hidden = false;
      els.error.textContent = `Importação recusada:\n${error.message}`;
    } finally {
      els.file.value = '';
    }
  });

  loadExample('delivery');
})();
