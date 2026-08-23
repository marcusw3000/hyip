# ElectroYield MVP

Aplicacao web de crowdinvesting com aportes simulados e aprovacao administrativa.

## Executar localmente

1. Crie um projeto no Supabase.
2. Execute `supabase/migrations/20260823101500_initial_schema.sql` no SQL Editor.
3. Antes de criar usuarios, altere `admin@example.com` na tabela `app_settings` para o e-mail do primeiro administrador.
4. Copie `.env.example` para `.env.local` e informe `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
5. Execute `npm run dev`.

O Supabase pode exigir confirmacao de e-mail conforme as configuracoes do projeto. O primeiro usuario registrado com o e-mail configurado recebe o perfil `admin`; os demais recebem `investor`.

## Limites do MVP

- Nao processa PIX, cartao, saque, custodia ou qualquer pagamento real.
- KYC e apenas um status interno; documentos nao sao recebidos ou armazenados.
- Uma solicitacao aprovada aumenta o total captado em uma transacao no banco. Solicitacoes recusadas nao alteram o pool.
