# Niques Cake

App para gerenciar encomendas, clientes, receitas (custo e preço) e caixa de um negócio de bolos decorados.
Feito para celular. React + Vite + Supabase (banco e login).

## Configurar o Supabase
1. Crie um projeto em supabase.com.
2. SQL Editor: cole `supabase/schema.sql` e rode. (Projeto já existente? Rode só `supabase/cardapio.sql`.)
3. Authentication > Users > Add user: crie o e-mail e a senha de uso (marque Auto Confirm).
4. Authentication > Sign In / Providers > Email: desligue "Allow new users to sign up".
5. Project Settings > API: copie a Project URL e a chave `anon public`.

## Rodar
    cp .env.example .env.local   # preencha as duas variáveis
    npm install
    npm run dev

## Publicar (Netlify)
Importe o repositório e, em Site configuration > Environment variables, crie
`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. O `netlify.toml` já define o build.
