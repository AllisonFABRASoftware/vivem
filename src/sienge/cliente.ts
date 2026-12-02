/**
 * Cliente mínimo da API pública do Sienge (REST v1, Basic auth).
 * Doc: https://api.sienge.com.br/v1/docs/  — limite de 200 requisições/min por subdomínio.
 * Campos marcados "não confirmado" vieram de resumo da documentação e precisam de teste com dados reais.
 */

export interface ConfigSienge {
  subdominio: string;
  usuario: string;
  senha: string;
  /** Injetável para testes. */
  fetch?: typeof fetch;
  /** Tentativas extras quando o Sienge responde 429. */
  tentativas429?: number;
  esperar?: (ms: number) => Promise<void>;
}

export interface Pagina<T> {
  resultSetMetadata?: { count: number; offset: number; limit: number };
  results: T[];
}

export interface PedidoCompra {
  id: number;
  formattedPurchaseOrderId?: string;
  status: string;
  authorized: boolean;
  supplierId: number;
  buildingId: number;
  buyerId?: string;
  date: string;
  costCenterId?: number;
  totalAmount: number;
  [campo: string]: unknown;
}

/** Não confirmado: nomes vindos de resumo da doc. */
export interface ItemPedidoCompra {
  itemNumber: number;
  resourceId: number;
  resourceDescription?: string;
  resourceCode?: string;
  unitOfMeasure?: string;
  quantity: number;
  unitPrice: number;
  netPrice?: number;
  [campo: string]: unknown;
}

/** Não confirmado. */
export interface ApropriacaoItemPedido {
  buildingUnitId: number;
  costEstimationItemReference: string;
  percentage: number;
}

export interface Empreendimento {
  id: number;
  name: string;
  commercialName?: string;
  cnpj?: string;
  type?: string;
  creationDate?: string;
  companyId?: number;
  companyName?: string;
  [campo: string]: unknown;
}

export interface PlanilhaOrcamento {
  id: number;
  description: string;
  status: "LOCKED" | "UNLOCKED";
}

export interface ItemPlanilhaOrcamento {
  id: string;
  wbsCode: string;
  workItemId: number;
  description: string;
  unitOfMeasure: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Credor {
  id: number;
  name: string;
  tradeName?: string;
  cnpj?: string;
  active: boolean;
  phones?: { ddd: string; number: string; main: boolean; type: number }[];
  contacts?: { contactId: number; name: string; email?: string }[];
  [campo: string]: unknown;
}

export interface Hook {
  id: string;
  url: string;
  token?: string;
  events: string[];
}

export class ErroSienge extends Error {
  readonly status: number;
  readonly corpo: string;
  constructor(status: number, corpo: string, caminho: string) {
    super(`Sienge respondeu ${status} em ${caminho}`);
    this.status = status;
    this.corpo = corpo;
  }
}

export class ClienteSienge {
  private readonly base: string;
  private readonly auth: string;
  private readonly f: typeof fetch;
  private readonly tentativas429: number;
  private readonly esperar: (ms: number) => Promise<void>;

  constructor(cfg: ConfigSienge) {
    if (!cfg.subdominio || !cfg.usuario || !cfg.senha) throw new Error("Configuração do Sienge incompleta");
    this.base = `https://api.sienge.com.br/${encodeURIComponent(cfg.subdominio)}/public/api/v1`;
    this.auth = "Basic " + Buffer.from(`${cfg.usuario}:${cfg.senha}`).toString("base64");
    this.f = cfg.fetch ?? fetch;
    this.tentativas429 = cfg.tentativas429 ?? 3;
    this.esperar = cfg.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  static doAmbiente(env: NodeJS.ProcessEnv = process.env): ClienteSienge {
    return new ClienteSienge({
      subdominio: env.SIENGE_SUBDOMINIO ?? "",
      usuario: env.SIENGE_USUARIO ?? "",
      senha: env.SIENGE_SENHA ?? "",
    });
  }

  async get<T>(caminho: string, query: Record<string, string | number | boolean | undefined> = {}): Promise<T> {
    const url = new URL(this.base + caminho);
    for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));
    for (let tentativa = 0; ; tentativa++) {
      const resp = await this.f(url, { headers: { Authorization: this.auth, Accept: "application/json" } });
      if (resp.status === 429 && tentativa < this.tentativas429) {
        await this.esperar(15_000 * (tentativa + 1));
        continue;
      }
      if (!resp.ok) throw new ErroSienge(resp.status, await resp.text(), caminho);
      return (await resp.json()) as T;
    }
  }

  /** Percorre todas as páginas de um recurso paginado. */
  async todos<T>(caminho: string, query: Record<string, string | number | boolean | undefined> = {}, limite = 200): Promise<T[]> {
    const saida: T[] = [];
    for (let offset = 0; ; offset += limite) {
      const pagina = await this.get<Pagina<T>>(caminho, { ...query, limit: limite, offset });
      saida.push(...pagina.results);
      const total = pagina.resultSetMetadata?.count;
      if (pagina.results.length < limite || (total !== undefined && saida.length >= total)) return saida;
    }
  }

  // ---- Pedidos de compra
  pedido(id: number) {
    return this.get<PedidoCompra>(`/purchase-orders/${id}`);
  }
  itensDoPedido(id: number) {
    return this.todos<ItemPedidoCompra>(`/purchase-orders/${id}/items`);
  }
  apropriacoesDoItem(id: number, itemNumber: number) {
    return this.todos<ApropriacaoItemPedido>(`/purchase-orders/${id}/items/${itemNumber}/buildings-appropriations`);
  }
  pedidosDaObra(buildingId: number, startDate: string, endDate: string) {
    return this.todos<PedidoCompra>("/purchase-orders", { buildingId, startDate, endDate });
  }

  // ---- Obras e orçamento
  empreendimentos(type?: 1 | 2 | 3 | 4) {
    return this.todos<Empreendimento>("/enterprises", { type });
  }
  empreendimento(id: number) {
    return this.get<Empreendimento>(`/enterprises/${id}`);
  }
  planilhasDoOrcamento(buildingId: number) {
    return this.todos<PlanilhaOrcamento>(`/building-cost-estimations/${buildingId}/sheets`);
  }
  itensDaPlanilha(buildingId: number, unidadeId: number) {
    return this.todos<ItemPlanilhaOrcamento>(`/building-cost-estimations/${buildingId}/sheets/${unidadeId}/items`);
  }

  // ---- Credores
  credor(id: number) {
    return this.get<Credor>(`/creditors/${id}`);
  }

  // ---- Webhooks
  hooks() {
    return this.todos<Hook>("/hooks");
  }
}

/** Webhooks que a automação usa (nomes do índice oficial de webhooks do Sienge). */
export const EVENTOS_USADOS = [
  "PURCHASE_ORDER_ITEM_MODIFIED",
  "PURCHASE_ORDER_AUTHORIZATION_CHANGED",
  "COST_CENTER_CREATED",
  "BUILDING_COST_ESTIMATION_UPDATED",
] as const;
