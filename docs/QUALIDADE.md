# Plano de qualidade

## Fluxos críticos
1. Doar: preencher → QR Code → anexar comprovante → censura → enviar.
2. Admin registra o pagamento da fatura com comprovante, e o saldo é descontado.
3. Admin recusa uma doação falsa, e ela sai do ranking e do saldo.
4. Status da fatura: aberta → bloqueado (dia 5, 23h) → expirada (dia 11).

## Critérios de aceite
```gherkin
Funcionalidade: Doação
  Cenário: doação auto-declarada
    Dado que preenchi valor 20, nome "Fulano Teste" e apelido "Fulaninho"
    Quando gero o QR Code
    Então o Pix copia e cola tem a chave aleatória e o valor 20.00
    Quando anexo o comprovante
    Então CPF, agência, conta, chave e telefone aparecem tarjados antes do envio
    E depois de enviar, "Fulaninho" aparece no ranking com R$ 20,00
    E o nome "Fulano Teste" não aparece em nenhuma página pública

Funcionalidade: Fatura
  Cenário: fatura vencida
    Dado que a fatura do mês não foi paga
    Quando são 23h do dia 5 em Brasília
    Então o site mostra "servidor bloqueado" com a contagem até o dia 11

  Cenário: pagamento registrado
    Dado que um admin anexou o comprovante da fatura de dezembro
    Então o saldo é descontado do valor pago
    E o comprovante tarjado fica visível em "Pagamentos do servidor"
```

## Definição de pronto
- `npm test` passando.
- Fluxo 1 conferido no navegador.
- Nenhum dado de doador (nome, comprovante) acessível sem login de admin; conferido pelas regras do `schema.sql`.

## Pendências
- E2E (Cypress + Cucumber) dos fluxos acima, quando o Supabase estiver criado.
- Pentest antes de divulgar o link (escopo: o próprio Supabase e o site).
