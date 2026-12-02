---
name: conferir-recebimento
description: Confere NF e boleto enviados pelo Power Apps contra o pedido do Sienge e devolve liberar, receber com alerta, devolver ou não descarregar. Use quando a rotina for acionada por um recebimento novo.
---

# Conferir recebimento na obra

Entrada: obra, número do pedido informado e as fotos da NF e do boleto (caminhos na pasta da obra).

1. Se o número do pedido não existir no Sienge para a obra, o resultado é `nao_descarregar`.
2. Leia as fotos e extraia: CNPJ emitente e destinatário, itens (código, descrição, quantidade, preço unitário), forma de pagamento e vencimento da NF; CNPJ beneficiário, pagador, valor e vencimento do boleto. Se algum campo estiver ilegível, devolva o resultado pedindo nova foto, sem chutar valores.
3. Monte `PedidoParaConferencia` com os dados do Sienge (itens, fornecedor, previsão financeira).
4. Rode `conferirRecebimento` com `hoje` e `prazoMinimoDias` (pendente: 15 ou 20; usar 15 até o gestor decidir).
5. Envie o veredito e os achados ao fluxo "Resultado" do Power Automate.

O estoque continua sendo lançado pelo Sienge quando a NF é protocolada. Não lance nada no Sienge.
