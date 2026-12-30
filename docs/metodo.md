# Cómo funciona

Todo parte de una tabla con tres columnas: caso, actividad y fecha. `src/core` contiene los cálculos y no depende de la interfaz.

## 1. Descubrir el mapa

Para cada caso se ordenan los eventos por hora. Cada par de actividades seguidas suma uno a un camino del grafo de sucesión directa. De cada camino se guarda cuántas veces ocurrió, en cuántos casos, la mediana de tiempo y el total.

Una propiedad permite comprobar el resultado: lo que entra a cada actividad es igual a lo que sale.

## 2. Simplificar sin romper

Un registro real produce un mapa ilegible, con casi todo conectado con todo. Borrar los caminos menos usados deja actividades sueltas.

Por eso primero se construyen dos árboles con los caminos más frecuentes: uno desde el inicio y otro hacia el final. Con ellos, toda actividad se alcanza desde el inicio y llega al final. Después se agregan los demás caminos, del más usado al menos usado, hasta el nivel de detalle elegido.

## 3. Comparar con las reglas

Las rutas marcadas como correctas forman un modelo de transiciones permitidas. Para cada caso se busca la alineación de menor costo:

| Movimiento | Significado | Costo |
|---|---|---|
| Coincide | El paso ocurrió y estaba permitido | 0 |
| Sobra | Ocurrió, pero el modelo no lo permite ahí | 1 |
| Falta | El modelo lo pide y no ocurrió | 1 |

Es un camino mínimo sobre el producto entre los eventos leídos y el estado del modelo. Como los costos son 0 y 1, alcanza una cola de dos extremos en lugar de Dijkstra.

El ajuste es `1 - costo / (pasos del caso + ruta correcta más corta)`.

Un modelo hecho con transiciones puede aceptar combinaciones de las rutas marcadas, no solo las rutas exactas. Es una decisión: permite que un caso siga la primera mitad de una ruta y la segunda mitad de otra.

## 4. Animar

Consultar la posición sobre una curva en cada cuadro es lento. Al dibujar el mapa se toman 41 puntos por camino y luego se interpola entre ellos. Los puntos van en un lienzo aparte, encima del SVG.

## Referencias

- W. van der Aalst, *Process Mining: Data Science in Action*, Springer, 2016.
- A. Adriansyah, *Aligning Observed and Modeled Behavior*, tesis doctoral, TU Eindhoven, 2014.
