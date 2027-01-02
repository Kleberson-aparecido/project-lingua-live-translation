'use strict';

/*
 * BIFURCA — motor de simulação de correções históricas.
 *
 * Modelo bitemporal:
 * - factDate: quando o fato aconteceu no mundo real.
 * - recordedAt: quando o sistema soube daquele fato/correção.
 *
 * O evento original nunca é alterado. Uma correção é outro registro,
 * ligado ao evento-alvo, aplicado somente na linha do tempo corrigida
 * (ou em uma consulta "como sabíamos em tal data").
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.BifurcaEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const PATCHABLE_FIELDS = ['entity', 'type', 'factDate', 'value', 'quantity', 'status', 'description'];
  const OPERATORS = {
    '>=': (a, b) => a >= b,
    '>': (a, b) => a > b,
    '<=': (a, b) => a <= b,
    '<': (a, b) => a < b,
    '==': (a, b) => a === b,
    '!=': (a, b) => a !== b
  };

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function isValidDateOnly(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function isValidTimestamp(value) {
    if (typeof value !== 'string' || !value.trim()) return false;
    if (isValidDateOnly(value)) return true;
    // Exige data completa; aceita hora com ou sem fuso, mas rejeita texto solto.
    if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(value)) return false;
    return Number.isFinite(Date.parse(value.replace(' ', 'T')));
  }

  function timestampValue(value) {
    return Date.parse(isValidDateOnly(value) ? `${value}T00:00:00.000Z` : value.replace(' ', 'T'));
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function requireText(errors, object, field, label, path) {
    if (typeof object[field] !== 'string' || !object[field].trim()) {
      errors.push(`${path}.${field}: ${label} é obrigatório e deve ser texto.`);
    }
  }

  function validateEvent(event, index, errors) {
    const path = `eventos[${index}]`;
    if (!isPlainObject(event)) {
      errors.push(`${path}: cada evento deve ser um objeto.`);
      return;
    }
    requireText(errors, event, 'id', 'o identificador', path);
    requireText(errors, event, 'entity', 'a entidade', path);
    requireText(errors, event, 'type', 'o tipo', path);
    if (!isValidDateOnly(event.factDate)) errors.push(`${path}.factDate: use uma data válida no formato AAAA-MM-DD.`);
    if (!isValidTimestamp(event.recordedAt)) errors.push(`${path}.recordedAt: use data ou data/hora válida.`);
    if (typeof event.value !== 'number' || !Number.isFinite(event.value)) {
      errors.push(`${path}.value: o valor deve ser um número finito.`);
    }
    if (event.quantity !== undefined && (typeof event.quantity !== 'number' || !Number.isFinite(event.quantity))) {
      errors.push(`${path}.quantity: a quantidade deve ser um número finito.`);
    }
    if (event.status !== undefined && typeof event.status !== 'string') errors.push(`${path}.status: deve ser texto.`);
    if (event.description !== undefined && typeof event.description !== 'string') errors.push(`${path}.description: deve ser texto.`);
  }

  function validatePatch(patch, path, errors) {
    if (!isPlainObject(patch) || Object.keys(patch).length === 0) {
      errors.push(`${path}: informe ao menos um campo para corrigir.`);
      return;
    }
    for (const [field, value] of Object.entries(patch)) {
      if (!PATCHABLE_FIELDS.includes(field)) {
        errors.push(`${path}.${field}: campo não corrigível. Permitidos: ${PATCHABLE_FIELDS.join(', ')}.`);
        continue;
      }
      if (['entity', 'type', 'status', 'description'].includes(field) && (typeof value !== 'string' || !value.trim())) {
        errors.push(`${path}.${field}: deve ser texto não vazio.`);
      }
      if (field === 'factDate' && !isValidDateOnly(value)) errors.push(`${path}.factDate: use AAAA-MM-DD válido.`);
      if (['value', 'quantity'].includes(field) && (typeof value !== 'number' || !Number.isFinite(value))) {
        errors.push(`${path}.${field}: deve ser número finito.`);
      }
    }
  }

  function validateDataset(events, corrections) {
    const errors = [];
    if (!Array.isArray(events)) errors.push('eventos: deve ser uma lista.');
    if (!Array.isArray(corrections)) errors.push('correcoes: deve ser uma lista.');
    if (errors.length) return errors;

    events.forEach((event, index) => validateEvent(event, index, errors));
    const eventById = new Map();
    events.forEach((event, index) => {
      if (!isPlainObject(event) || typeof event.id !== 'string') return;
      if (eventById.has(event.id)) errors.push(`eventos[${index}].id: identificador duplicado “${event.id}”.`);
      else eventById.set(event.id, event);
    });

    const correctionIds = new Set();
    corrections.forEach((correction, index) => {
      const path = `correcoes[${index}]`;
      if (!isPlainObject(correction)) {
        errors.push(`${path}: cada correção deve ser um objeto.`);
        return;
      }
      requireText(errors, correction, 'id', 'o identificador', path);
      requireText(errors, correction, 'targetId', 'o evento-alvo', path);
      if (!isValidTimestamp(correction.recordedAt)) errors.push(`${path}.recordedAt: use data ou data/hora válida.`);
      if (correction.reason !== undefined && typeof correction.reason !== 'string') errors.push(`${path}.reason: deve ser texto.`);
      validatePatch(correction.patch, `${path}.patch`, errors);

      if (typeof correction.id === 'string') {
        if (correctionIds.has(correction.id)) errors.push(`${path}.id: identificador duplicado “${correction.id}”.`);
        correctionIds.add(correction.id);
      }
      const target = eventById.get(correction.targetId);
      if (typeof correction.targetId === 'string' && correction.targetId.trim() && !target) {
        errors.push(`${path}.targetId: evento “${correction.targetId}” não existe.`);
      }
      if (target && isValidTimestamp(target.recordedAt) && isValidTimestamp(correction.recordedAt) &&
          timestampValue(correction.recordedAt) < timestampValue(target.recordedAt)) {
        errors.push(`${path}.recordedAt: correção não pode ser registrada antes do evento original.`);
      }
    });
    return errors;
  }

  function assertValid(events, corrections) {
    const errors = validateDataset(events, corrections);
    if (errors.length) {
      const error = new Error(errors.join('\n'));
      error.validationErrors = errors;
      throw error;
    }
  }

  function normalizeEvent(event) {
    return {
      id: event.id.trim(),
      entity: event.entity.trim(),
      type: event.type.trim(),
      factDate: event.factDate,
      recordedAt: event.recordedAt,
      value: event.value,
      quantity: event.quantity === undefined ? 1 : event.quantity,
      status: event.status === undefined ? 'ativo' : event.status.trim(),
      description: event.description === undefined ? '' : event.description
    };
  }

  function sortEvents(events) {
    return [...events].sort((a, b) =>
      a.factDate.localeCompare(b.factDate) ||
      timestampValue(a.recordedAt) - timestampValue(b.recordedAt) ||
      a.id.localeCompare(b.id)
    );
  }

  function sortCorrections(corrections) {
    return [...corrections].sort((a, b) =>
      timestampValue(a.recordedAt) - timestampValue(b.recordedAt) ||
      a.id.localeCompare(b.id)
    );
  }

  /**
   * Replay determinístico. Sem correções, devolve a linha original.
   * Com knownAt, aplica só correções registradas até aquele instante:
   * é a pergunta bitemporal “o que sabíamos naquela data?”.
   */
  function replay(events, corrections = [], options = {}) {
    assertValid(events, corrections);
    if (options.knownAt !== undefined && !isValidTimestamp(options.knownAt)) {
      throw new Error('knownAt: use data ou data/hora válida.');
    }
    const knownLimit = options.knownAt === undefined ? Infinity : timestampValue(options.knownAt);
    const effectiveById = new Map();
    const originals = events.map(normalizeEvent);

    for (const original of originals) {
      effectiveById.set(original.id, {
        ...clone(original),
        original: clone(original),
        appliedCorrectionIds: [],
        corrected: false
      });
    }

    for (const correction of sortCorrections(corrections)) {
      if (timestampValue(correction.recordedAt) > knownLimit) continue;
      const current = effectiveById.get(correction.targetId);
      const before = clone(current);
      for (const field of PATCHABLE_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(correction.patch, field)) {
          current[field] = typeof correction.patch[field] === 'string'
            ? correction.patch[field].trim()
            : correction.patch[field];
        }
      }
      current.appliedCorrectionIds.push(correction.id);
      current.corrected = PATCHABLE_FIELDS.some(field => current[field] !== current.original[field]);
      current.lastCorrection = {
        id: correction.id,
        recordedAt: correction.recordedAt,
        reason: correction.reason || '',
        changedFields: PATCHABLE_FIELDS.filter(field => before[field] !== current[field])
      };
    }

    return sortEvents([...effectiveById.values()]);
  }

  function isCounted(event) {
    return !['cancelado', 'cancelada', 'excluido', 'excluída', 'anulado', 'anulada'].includes(
      String(event.status || '').trim().toLocaleLowerCase('pt-BR')
    );
  }

  function matchesFilter(event, options = {}) {
    if (options.from && event.factDate < options.from) return false;
    if (options.to && event.factDate > options.to) return false;
    if (options.entity && event.entity !== options.entity) return false;
    if (options.type && event.type !== options.type) return false;
    return true;
  }

  function summarize(events) {
    const counted = events.filter(isCounted);
    const total = roundMoney(counted.reduce((sum, event) => sum + event.value, 0));
    const quantity = counted.reduce((sum, event) => sum + event.quantity, 0);
    return {
      count: counted.length,
      cancelledCount: events.length - counted.length,
      total,
      quantity: roundMoney(quantity),
      average: counted.length ? roundMoney(total / counted.length) : 0,
      averageQuantity: counted.length ? roundMoney(quantity / counted.length) : 0
    };
  }

  function groupSummary(events, field) {
    const groups = new Map();
    for (const event of events) {
      const key = field === 'month' ? event.factDate.slice(0, 7) : event[field];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(event);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, items]) => ({ key, ...summarize(items) }));
  }

  function mergeGroups(originalGroups, correctedGroups) {
    const keys = new Set([...originalGroups.map(g => g.key), ...correctedGroups.map(g => g.key)]);
    const empty = { count: 0, cancelledCount: 0, total: 0, quantity: 0, average: 0, averageQuantity: 0 };
    return [...keys].sort().map(key => {
      const original = originalGroups.find(g => g.key === key) || { key, ...empty };
      const corrected = correctedGroups.find(g => g.key === key) || { key, ...empty };
      return {
        key,
        original,
        corrected,
        delta: {
          count: corrected.count - original.count,
          total: roundMoney(corrected.total - original.total),
          quantity: roundMoney(corrected.quantity - original.quantity),
          average: roundMoney(corrected.average - original.average)
        }
      };
    });
  }

  function validateDecisionRules(rules) {
    const errors = [];
    if (!Array.isArray(rules)) return ['regrasDecisao: deve ser uma lista.'];
    rules.forEach((rule, index) => {
      const path = `regrasDecisao[${index}]`;
      if (!isPlainObject(rule)) { errors.push(`${path}: deve ser objeto.`); return; }
      if (!rule.id || typeof rule.id !== 'string') errors.push(`${path}.id: obrigatório.`);
      if (!rule.label || typeof rule.label !== 'string') errors.push(`${path}.label: obrigatório.`);
      if (!['total', 'count', 'average', 'quantity'].includes(rule.metric)) errors.push(`${path}.metric: use total, count, average ou quantity.`);
      if (!OPERATORS[rule.operator]) errors.push(`${path}.operator: operador inválido.`);
      if (typeof rule.threshold !== 'number' || !Number.isFinite(rule.threshold)) errors.push(`${path}.threshold: deve ser número finito.`);
    });
    return errors;
  }

  function evaluateDecisions(events, rules = []) {
    const errors = validateDecisionRules(rules);
    if (errors.length) throw new Error(errors.join('\n'));
    return rules.map(rule => {
      const scoped = events.filter(event =>
        (!rule.entity || event.entity === rule.entity) &&
        (!rule.type || event.type === rule.type)
      );
      const summary = summarize(scoped);
      const actual = summary[rule.metric];
      const passed = OPERATORS[rule.operator](actual, rule.threshold);
      return {
        id: rule.id,
        label: rule.label,
        metric: rule.metric,
        operator: rule.operator,
        threshold: rule.threshold,
        actual,
        passed,
        outcome: passed ? (rule.trueLabel || 'Sim') : (rule.falseLabel || 'Não')
      };
    });
  }

  function metricDelta(original, corrected) {
    return {
      count: corrected.count - original.count,
      cancelledCount: corrected.cancelledCount - original.cancelledCount,
      total: roundMoney(corrected.total - original.total),
      quantity: roundMoney(corrected.quantity - original.quantity),
      average: roundMoney(corrected.average - original.average),
      averageQuantity: roundMoney(corrected.averageQuantity - original.averageQuantity)
    };
  }

  function buildImpactTrail(events, corrections, options, rules) {
    const ordered = sortCorrections(corrections);
    const trail = [];
    let previousEvents = replay(events, []).filter(event => matchesFilter(event, options));
    let previousSummary = summarize(previousEvents);
    let previousDecisions = evaluateDecisions(previousEvents, rules);

    ordered.forEach((correction, index) => {
      const applied = ordered.slice(0, index + 1);
      const beforeTarget = replay(events, ordered.slice(0, index)).find(event => event.id === correction.targetId);
      const afterTarget = replay(events, applied).find(event => event.id === correction.targetId);
      const currentEvents = replay(events, applied).filter(event => matchesFilter(event, options));
      const currentSummary = summarize(currentEvents);
      const currentDecisions = evaluateDecisions(currentEvents, rules);
      const changedFields = PATCHABLE_FIELDS.filter(field => beforeTarget[field] !== afterTarget[field]);
      const changedDecisions = currentDecisions
        .map((decision, decisionIndex) => ({ before: previousDecisions[decisionIndex], after: decision }))
        .filter(pair => pair.before.passed !== pair.after.passed || pair.before.outcome !== pair.after.outcome)
        .map(pair => ({ id: pair.after.id, label: pair.after.label, before: pair.before.outcome, after: pair.after.outcome }));
      const delta = metricDelta(previousSummary, currentSummary);
      trail.push({
        correctionId: correction.id,
        targetId: correction.targetId,
        recordedAt: correction.recordedAt,
        reason: correction.reason || '',
        changedFields,
        before: Object.fromEntries(PATCHABLE_FIELDS.map(field => [field, beforeTarget[field]])),
        after: Object.fromEntries(PATCHABLE_FIELDS.map(field => [field, afterTarget[field]])),
        summaryBefore: previousSummary,
        summaryAfter: currentSummary,
        delta,
        changedDecisions,
        hasImpact: changedFields.length > 0 && (
          Object.values(delta).some(value => value !== 0) || changedDecisions.length > 0 ||
          matchesFilter(beforeTarget, options) !== matchesFilter(afterTarget, options)
        )
      });
      previousEvents = currentEvents;
      previousSummary = currentSummary;
      previousDecisions = currentDecisions;
    });
    return trail;
  }

  function compare(events, corrections = [], options = {}) {
    assertValid(events, corrections);
    if (options.from && !isValidDateOnly(options.from)) throw new Error('from: use AAAA-MM-DD válido.');
    if (options.to && !isValidDateOnly(options.to)) throw new Error('to: use AAAA-MM-DD válido.');
    if (options.from && options.to && options.from > options.to) throw new Error('Período inválido: início depois do fim.');
    const rules = options.decisionRules || [];
    const ruleErrors = validateDecisionRules(rules);
    if (ruleErrors.length) throw new Error(ruleErrors.join('\n'));

    const originalTimeline = replay(events, []);
    const correctedTimeline = replay(events, corrections);
    const originalFiltered = originalTimeline.filter(event => matchesFilter(event, options));
    const correctedFiltered = correctedTimeline.filter(event => matchesFilter(event, options));
    const originalSummary = summarize(originalFiltered);
    const correctedSummary = summarize(correctedFiltered);
    const originalDecisions = evaluateDecisions(originalFiltered, rules);
    const correctedDecisions = evaluateDecisions(correctedFiltered, rules);
    const decisions = correctedDecisions.map((decision, index) => ({
      ...decision,
      originalActual: originalDecisions[index].actual,
      originalOutcome: originalDecisions[index].outcome,
      changed: originalDecisions[index].passed !== decision.passed
    }));

    const correctedById = new Map(correctedTimeline.map(event => [event.id, event]));
    const eventComparison = originalTimeline.map(original => {
      const corrected = correctedById.get(original.id);
      return {
        id: original.id,
        original,
        corrected,
        changedFields: PATCHABLE_FIELDS.filter(field => original[field] !== corrected[field]),
        includedOriginal: matchesFilter(original, options),
        includedCorrected: matchesFilter(corrected, options)
      };
    });

    return {
      filters: { from: options.from || null, to: options.to || null, entity: options.entity || null, type: options.type || null },
      original: { events: originalFiltered, summary: originalSummary, decisions: originalDecisions },
      corrected: { events: correctedFiltered, summary: correctedSummary, decisions: correctedDecisions },
      delta: metricDelta(originalSummary, correctedSummary),
      decisions,
      byEntity: mergeGroups(groupSummary(originalFiltered, 'entity'), groupSummary(correctedFiltered, 'entity')),
      byType: mergeGroups(groupSummary(originalFiltered, 'type'), groupSummary(correctedFiltered, 'type')),
      byMonth: mergeGroups(groupSummary(originalFiltered, 'month'), groupSummary(correctedFiltered, 'month')),
      eventComparison,
      impactTrail: buildImpactTrail(events, corrections, options, rules),
      preservedOriginals: events.map(event => clone(normalizeEvent(event)))
    };
  }

  function parseNumber(value) {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string') return NaN;
    const cleaned = value.trim().replace(/\s/g, '');
    // Aceita 1234.56 e 1.234,56 / 1234,56.
    const normalized = cleaned.includes(',')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned;
    return Number(normalized);
  }

  function normalizeImportedEvent(row) {
    const pick = (...names) => {
      for (const name of names) if (row[name] !== undefined && row[name] !== '') return row[name];
      return undefined;
    };
    return {
      id: String(pick('id', 'identificador', 'codigo', 'código') ?? '').trim(),
      entity: String(pick('entity', 'entidade', 'loja', 'funcionario', 'funcionário', 'produto') ?? '').trim(),
      type: String(pick('type', 'tipo', 'categoria') ?? '').trim(),
      factDate: String(pick('factDate', 'data_fato', 'dataFato', 'data') ?? '').trim(),
      recordedAt: String(pick('recordedAt', 'data_registro', 'dataRegistro', 'registrado_em') ?? '').trim(),
      value: parseNumber(pick('value', 'valor')),
      quantity: pick('quantity', 'quantidade', 'qtd') === undefined ? 1 : parseNumber(pick('quantity', 'quantidade', 'qtd')),
      status: String(pick('status', 'situacao', 'situação') ?? 'ativo').trim(),
      description: String(pick('description', 'descricao', 'descrição', 'obs') ?? '')
    };
  }

  function parseCsv(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('CSV vazio.');
    const firstLine = text.split(/\r?\n/).find(line => line.trim()) || '';
    const delimiter = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      const next = text[i + 1];
      if (quoted) {
        if (char === '"' && next === '"') { cell += '"'; i += 1; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"') quoted = true;
      else if (char === delimiter) { row.push(cell); cell = ''; }
      else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (char !== '\r') cell += char;
    }
    if (quoted) throw new Error('CSV inválido: aspas não fechadas.');
    row.push(cell);
    rows.push(row);
    const cleanRows = rows.filter(cells => cells.some(value => value.trim() !== ''));
    if (cleanRows.length < 2) throw new Error('CSV precisa de cabeçalho e ao menos uma linha.');
    const headers = cleanRows[0].map(header => header.trim());
    return cleanRows.slice(1).map(cells => {
      const object = {};
      headers.forEach((header, index) => { object[header] = cells[index] === undefined ? '' : cells[index].trim(); });
      return normalizeImportedEvent(object);
    });
  }

  function parseDataset(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Nenhum conteúdo para importar.');
    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      let parsed;
      try { parsed = JSON.parse(trimmed); } catch (error) { throw new Error(`JSON inválido: ${error.message}`); }
      if (Array.isArray(parsed)) return { events: parsed.map(normalizeImportedEvent), corrections: [] };
      const events = parsed.events || parsed.eventos;
      const corrections = parsed.corrections || parsed.correcoes || parsed.correções || [];
      if (!Array.isArray(events)) throw new Error('JSON deve ser uma lista de eventos ou objeto com “events/eventos”.');
      return { events: events.map(normalizeImportedEvent), corrections: clone(corrections) };
    }
    return { events: parseCsv(text), corrections: [] };
  }

  return {
    PATCHABLE_FIELDS,
    validateDataset,
    replay,
    compare,
    summarize,
    evaluateDecisions,
    parseCsv,
    parseDataset,
    isValidDateOnly,
    isValidTimestamp
  };
});
