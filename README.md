# BIFURCA — Laboratório de Simulação de Correções Históricas

> E se um dado antigo estava errado? O BIFURCA não apaga o passado: ele cria uma bifurcação auditável, recalcula os relatórios nas duas linhas do tempo e mostra exatamente o que muda.

Projeto 04 da reconstrução dos **PROJECT 2027**, substituindo localmente o antigo `project-lingua-live-translation`. A publicação no GitHub ainda depende de aprovação do autor depois de ver o projeto funcionando.

## O problema

Em loja, delivery, folha de pagamento e estoque, erro antigo é comum:

- pedido lançado com valor duplicado;
- cancelamento descoberto depois do fechamento;
- hora extra aprovada com quantidade maior que a do ponto;
- entrada de estoque conferida com divergência;
- fato registrado com a data errada, caindo no mês errado.

A pergunta difícil não é só “qual é o valor certo?”. É: **se corrigirmos, quais relatórios, metas e decisões tomadas com o dado errado deixam de valer?**

## O mecanismo

O BIFURCA usa **event sourcing com modelo bitemporal**:

- **Data do fato (`factDate`)** — quando aquilo aconteceu no mundo real.
- **Data de registro (`recordedAt`)** — quando o sistema soube.
- **Evento original** — imutável; nunca é apagado nem sobrescrito.
- **Correção** — novo registro ligado ao evento-alvo (`targetId`), com data própria de registro, motivo e `patch` dos campos corrigidos.

A partir disso, o motor faz **replay determinístico** em duas linhas:

1. **Linha original** — só os eventos como foram registrados.
2. **Linha corrigida** — os mesmos eventos com as correções aplicadas em ordem de registro.

Também é possível perguntar **“o que sabíamos em tal data?”** (`knownAt`): o replay aplica somente correções registradas até aquele instante.

### O que a comparação entrega

- Totais, contagens, quantidades e médias: original, corrigido e delta.
- Relatórios recalculados por **entidade**, por **tipo** e por **mês do fato**.
- **Decisões por regras simples** (ex.: meta de total, média mínima, volume mínimo), marcando quais viram depois da correção.
- **Trilha de impacto evento a evento**: cada correção mostra campos alterados, efeito acumulado e decisão que muda naquele passo.
- Correção sem impacto é registrada como tal — conferir e manter também é informação.
- Correção de data pode mover um evento para dentro/fora do período analisado, e isso aparece na comparação.
- Eventos cancelados saem dos totais, mas continuam visíveis e contados separadamente.

## Como abrir

Sem instalação e sem servidor:

1. Abra `index.html` no navegador.
2. Escolha um exemplo: **Loja / delivery** ou **Folha e estoque**.
3. Ajuste período, entidade, meta e média mínima.
4. Edite os JSON de eventos/correções ou importe um arquivo JSON/CSV.
5. Clique em **Comparar linhas do tempo** e, se quiser, **Exportar relatório JSON**.

Tudo roda localmente. Nenhum dado é enviado para servidor e nenhuma API paga é usada.

## Formato dos dados

### Evento

```json
{
  "id": "ped-002",
  "entity": "Loja Centro",
  "type": "pedido delivery",
  "factDate": "2027-01-05",
  "recordedAt": "2027-01-05T21:05:00-03:00",
  "value": 180,
  "quantity": 3,
  "status": "entregue",
  "description": "Pedido lançado com valor duplicado"
}
```

### Correção

```json
{
  "id": "cor-001",
  "targetId": "ped-002",
  "recordedAt": "2027-01-22T10:00:00-03:00",
  "reason": "Conferência do caixa: valor estava duplicado.",
  "patch": { "value": 90 }
}
```

Campos corrigíveis: `entity`, `type`, `factDate`, `value`, `quantity`, `status` e `description`.

### Importação CSV

Aceita separador `;` ou `,`, aspas, cabeçalhos em português (`entidade`, `tipo`, `data_fato`, `data_registro`, `valor`, `quantidade`, `status`, `descricao`) e decimal brasileiro (`1.234,56`).

## Arquitetura

```text
index.html          interface em português
styles.css          visual premium azul/roxo, responsivo
src/engine.js       motor puro: validação, replay bitemporal, comparação,
                    relatórios, decisões, trilha de impacto, parser JSON/CSV
src/app.js          exemplos, controles, renderização segura (textContent),
                    importação local e exportação do relatório
tests/engine.test.js testes automatizados do motor
package.json        script de teste
```

O motor não depende da interface: funciona no navegador e em Node, o que permite testar a lógica isoladamente.

## Testes

Requer Node.js:

```bash
npm test
```

Cobertura atual: **13 testes**, incluindo:

- replay ordenado e determinístico, mesmo com entrada embaralhada;
- correção retroativa sem mutar/apagar o original;
- consulta bitemporal `knownAt` (antes/depois da correção);
- correção sem impacto com delta zero;
- múltiplas correções aplicadas em ordem de registro;
- decisão que muda ao cruzar a meta;
- comparação por período e entidade;
- correção de data movendo evento entre períodos;
- entrada inválida rejeitada com mensagens claras;
- correção registrada antes do evento original rejeitada;
- importação CSV brasileiro e JSON com eventos/correções.

## Projetos parecidos — diferença honesta

- **XTDB** é um banco de dados bitemporal: guarda histórico e permite consultar o passado. O BIFURCA não é um banco; é um laboratório que **simula o impacto** de uma correção sobre relatórios e decisões já produzidos.
- **Temporal** executa workflows duráveis com histórico e replay. O replay aqui não retoma processo: ele reconstrói **linhas do tempo de dados** para comparar original × corrigido.

Não afirmamos novidade absoluta nem que “nunca foi criado”. A investigação de anterioridade foi preliminar. A proposta de originalidade está na combinação específica: correção retroativa como bifurcação auditável, com trilha de impacto por correção e decisões recalculadas, em protótipo local e testável.

## Limites honestos

- Não descobre sozinho qual dado é o verdadeiro; alguém precisa declarar a correção e o motivo.
- Domínio delimitado: eventos com valor/quantidade e regras de decisão simples, não um banco temporal empresarial completo.
- Sem backend, login, persistência ou colaboração; os dados vivem na tela/importação/exportação.
- Sem compreensão de linguagem natural e sem “IA” fingida: é algoritmo determinístico, auditável e testado.
- Valores monetários usam arredondamento para centavos; não é um motor contábil/fiscal certificado.

## Segurança e privacidade

- Dados de exemplo 100% fictícios.
- Nenhum segredo, chave ou dado real no repositório.
- Importação e exportação acontecem no navegador do usuário.
- A interface renderiza conteúdo do usuário com `textContent`, sem injetar HTML.
- Validação rejeita IDs duplicados, datas inválidas, valores não finitos, alvo inexistente e campos não corrigíveis.

## Roadmap possível

- Persistência local opcional (IndexedDB) com histórico de experimentos.
- Regras de decisão compostas por entidade/tipo na interface.
- Gráfico de divergência acumulada entre as duas linhas.
- Importação de correções por CSV e modelo de planilha para download.
- Comparação de três cenários: original, corrigido parcial e corrigido total.

## Autor

**Kleberson Aparecido Batista** — Kleber Digital  
GitHub: https://github.com/Kleberson-aparecido
