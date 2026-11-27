# Nexus: site de apresentação

Página única e estática do [Nexus](https://github.com/Felipe-1507/nexus). O site publicado é só HTML, CSS e
JavaScript. O único passo de build é empacotar a galáxia (Three.js), e o resultado já fica versionado em
`assets/js/galaxy/`.

## Estrutura

| Caminho | O quê |
|---|---|
| `index.html` | A página inteira |
| `assets/css/tokens.css` | Cores **geradas** da paleta do app. Não edite à mão |
| `assets/css/site.css` | Estilos (só usa as variáveis de `tokens.css`) |
| `assets/js/main.js` | Cabeçalho, história da galáxia, seletor de modo, trilho de capturas |
| `assets/js/galaxy/` | Galáxia empacotada (gerada por `npm run build`) |
| `src/galaxy/` | Código-fonte da galáxia: cena, shaders e pós-processamento (Alta/Ultra) |
| `assets/img/` | Logo, ícones, imagens de reserva da galáxia e imagem de compartilhamento |
| `scripts/` | `sync-palette.mjs` (cores), `build.mjs` (galáxia), `serve.mjs` (servidor local) |

## Comandos

```
npm install        # só para mexer na galáxia (three e rolldown)
npm run colors     # gera tokens.css a partir de ../nexus/src/shared/palette.ts
npm run build      # empacota src/galaxy em assets/js/galaxy
npm run serve      # http://127.0.0.1:5175
```

## A galáxia

- Fica fixa atrás da página e só desenha quando a abertura ou a seção "Galáxia" estão na tela, e a aba está visível.
- Entra na primeira interação (mexer o mouse, rolar, tocar) ou alguns segundos depois de a página abrir. Até lá,
  e quando não há WebGL 2 ou o navegador pede economia de dados, aparece uma imagem.
- Com "reduzir movimento" ligado, nada se mexe sozinho: a câmera troca de cena sem animação.
- Modos iguais aos do app: Leve, Original, Alta, Ultra e Automático. O Automático começa conforme o aparelho e
  desce um nível quando a cena fica abaixo de uns 24 quadros por segundo por 3 segundos.

### Refazer as imagens de reserva

Com o servidor local rodando, o endereço `?still=alta&frame=0.24` mostra só a galáxia, num quadro fixo. Capture com o
Chrome sem janela e converta para WebP (`galaxia-1920.webp` 1920×1080, `galaxia-1280.webp` 1280×720,
`galaxia-retrato.webp` 720×1280 com `frame=0`):

```
chrome --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --hide-scrollbars \
  --window-size=1920,1080 --virtual-time-budget=20000 --screenshot=wide.png \
  "http://127.0.0.1:5175/?still=alta&frame=0.24"
```
