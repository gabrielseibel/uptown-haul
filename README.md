# Uptown Haul

Entregue vacas, e depois uma casa inteira, na cidade que fica **acima** da sua cabeça. O mundo é o lado de dentro de um cilindro que gira, e a gravidade vem só desse giro. Roda no navegador, no computador e no celular.

- **A favor do giro** você pesa o dobro, e a ponte de corda não aguenta.
- **Contra o giro** você fica leve. Perto de 120 km/h as vacas flutuam e o freio quase não funciona.
- **Perto do eixo** quase não há peso: a casa levanta da carreta e só as cintas seguram.

## Controles

| Teclado | Controle | Celular | Ação |
|---|---|---|---|
| WASD ou setas | gatilhos e analógico | pedais e barra | dirigir, frear, dar ré |
| Espaço | B / círculo | freio de mão | freio de mão |
| C | Y / triângulo | botão | trocar a câmera |
| R | View | botão | recomeçar (custa US$ 500) |
| P | | botão | piloto automático |
| M | | botão | som |

## Rodar no computador

```sh
npm install
npm run dev
```

## Como é feito

- `core/`: física, regras e cenário em C++, compilados para WebAssembly por `core/build.sh`. O resultado (`src/core.js`) já está no repositório.
- `src/`: desenho em three.js, som e controles. `src/shading.js` faz a luz vir do eixo do cilindro em cada ponto.
- `tools/`: scripts que criam os modelos no Blender, as texturas e os sons.

## Testes

- `npm test`: regras do jogo em C++ e as duas entregas no WebAssembly
- `npm run build && node tests/play.mjs`: joga no navegador com teclado e com toque (precisa do Playwright)

Texturas da [Poly Haven](https://polyhaven.com) (CC0). Modelos e sons feitos para o jogo.
