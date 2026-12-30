# Process Mining Studio

Muestra cómo funciona de verdad un proceso a partir de los registros que ya guarda una empresa: qué rutas sigue, dónde espera y qué reglas se incumplen.

[Abrir la aplicación](https://joancalderon1809.github.io/process-mining-studio/) · [Cómo funciona](docs/metodo.md)

![CI](https://github.com/joancalderon1809/process-mining-studio/actions/workflows/ci.yml/badge.svg)

![Mapa de un proceso de compras con los casos moviéndose](docs/images/mapa.png)

## Qué hace

- **Mapa:** dibuja el proceso y reproduce los casos en el tiempo, como puntos que avanzan entre actividades.
- **Hallazgos:** calcula en qué paso se va el tiempo y cuánto cuesta repetir trabajo.
- **Rutas:** agrupa los casos por el camino que siguieron.
- **Reglas:** compara cada caso con las rutas correctas y dice qué paso faltó o sobró. También encuentra a quien pidió y aprobó lo mismo.
- **Tus datos:** abre un CSV con caso, actividad y fecha. El archivo se procesa en el navegador y no se envía a ningún lugar.

| Reglas | Casos |
|---|---|
| ![Desvíos frente a las rutas correctas](docs/images/reglas.png) | ![Historia de un caso](docs/images/casos.png) |

## Formato del archivo

```csv
caso,actividad,fecha,persona
OC-1001,Crear solicitud,2026-07-01 09:12,Ana
OC-1001,Aprobar solicitud,2026-07-01 17:40,Marta
```

Acepta coma, punto y coma o tabulación, y fechas `2026-07-01 09:12` o `01/07/2026 09:12`.

## Cómo ejecutarlo

Con Node 22:

```bash
npm install
npm run dev
```

## Pruebas

```bash
npm test
```

El cálculo de desvíos se compara con una solución exhaustiva en 256 rutas, y se comprueba que simplificar el mapa nunca deja una actividad sin conexión.

## Limitaciones

- Los dos registros de ejemplo son simulados.
- Con un solo registro por paso, el tiempo entre actividades incluye espera y trabajo.
- El mapa no distingue pasos paralelos: los muestra como órdenes distintos.
- No lee archivos XES.

Licencia MIT.
