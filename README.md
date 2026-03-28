# 🚌 GuaguaTime RD
### Simulador de Rutas y Costos del Transporte Público Dominicano

Aplicación web 100% en el navegador que permite planificar rutas de transporte público entre sectores de Santo Domingo, estimar tiempos y costos, comparar alternativas y guardar favoritos.

---

## 🚀 Instrucciones de Ejecución

### Opción A — Abrir directamente (recomendada)

```
1. Descarga o clona el repositorio
2. Abre index.html con cualquier navegador moderno
   (Chrome, Firefox, Edge, Safari)
```

> No requiere servidor, instalación, ni conexión a internet.

### Opción B — Servidor local (opcional)

Si el navegador bloquea recursos locales, usa un servidor ligero:

```bash
# Con Python 3
python -m http.server 8080
# Luego abre: http://localhost:8080

# Con Node.js (npx)
npx serve .
# Luego abre la URL que indique la consola
```

### Estructura de archivos

```
GuaguaTime_RD/
├── index.html 
├── styles.css
├── scripts.js
└── README.md      
```

> En producción, los datos de sectores, tramos y condiciones se separarían en archivos `.json` y se cargarían con `fetch()`.

---

## 🗺️ Cómo Usar la App

1. **Selecciona Origen** — escribe o haz clic en el campo "Origen" y elige un sector del autocompletado.
2. **Selecciona Destino** — igual con el campo "Destino". También puedes hacer clic en nodos del mapa SVG.
3. **(Opcional) Activa condiciones** — pulsa 🌧️ Lluvia, 🕐 Hora Pico o 🚫 Paro en la barra superior. Los tiempos y costos se recalculan automáticamente.
4. **Busca rutas** — pulsa el botón **Buscar Rutas**. Las rutas aparecerán ordenadas por tiempo por defecto.
5. **Ordena** — alterna entre ordenar por tiempo, costo o transbordos.
6. **Guarda favoritas** — pulsa ⭐ en cualquier ruta para guardarla. Persiste en `localStorage`.
7. **Ver en mapa** — pulsa 🗺️ Mapa en cualquier ruta para resaltar el trayecto en el mapa esquemático.
8. **Modo oscuro** — botón 🌙 en la cabecera. También respeta `prefers-color-scheme` del sistema.
9. **Idioma** — botón `EN` / `ES` para alternar entre español e inglés.

---

## 📐 Criterios de Cálculo

Todos los cálculos son **deterministas y documentados** en la propia app.

### Tiempo Total de Ruta

```
Tiempo_base = Σ tiempo_min de cada tramo

Por cada condición activa:
  Tiempo = Tiempo × (1 + tiempo_pct / 100)

Tiempo_total = REDONDEAR(Tiempo al minuto entero más cercano)
```

**Ejemplo:** Ruta con tiempo base de 30 min, con lluvia (+30%) y hora pico (+50%):
```
Paso 1 (lluvia):    30 × 1.30 = 39.0 min
Paso 2 (hora pico): 39 × 1.50 = 58.5 min
Tiempo total:       59 min (redondeado)
```

### Costo Total de Ruta

```
Costo_total = Σ costo de cada tramo + Σ costo_extra de cada condición activa
```

> El `costo_extra` de una condición se aplica **una sola vez por ruta**, sin importar cuántos tramos la componen.

**Ejemplo:** Ruta con costo base de RD$175, hora pico activa (costo_extra = RD$10):
```
Costo total = 175 + 10 = RD$185
```

### Condiciones y sus Efectos

| Condición    | Emoji | Tiempo adicional | Costo extra |
|--------------|-------|-----------------|-------------|
| Lluvia       | 🌧️   | +30%            | RD$0        |
| Hora Pico    | 🕐    | +50%            | RD$10       |
| Paro/Huelga  | 🚫    | +100%           | RD$50       |

> Múltiples condiciones se **multiplican en cascada** sobre el tiempo, no se suman.

### Ranking / Ordenamiento

| Criterio     | Comportamiento |
|--------------|----------------|
| Tiempo       | Ascendente — la ruta más rápida primero *(por defecto)* |
| Costo        | Ascendente — la ruta más barata primero |
| Transbordos  | Ascendente — la ruta más directa primero |

La primera ruta en el ranking siempre recibe la etiqueta **✦ MEJOR**.

---

## 🚌 Tipos de Transporte

| Tipo           | Ícono | Color de referencia |
|----------------|-------|---------------------|
| Guagua         | 🚌    | Verde  (`#006847`)  |
| Concho         | 🚗    | Ámbar  (`#B45309`)  |
| Carro Público  | 🚙    | Azul   (`#1D4ED8`)  |
| Motoconcho     | 🏍️   | Rojo   (`#B91C1C`)  |

---

## 🔎 Algoritmo de Búsqueda de Rutas

Se usa **BFS (Breadth-First Search)** sobre el grafo de tramos bidireccionales, con máximo **3 tramos** por ruta (equivale a 2 transbordos). Esto garantiza que:

- Se encuentran todas las rutas directas y con transbordos intermedios.
- No se generan rutas con ciclos.
- Los resultados son reproducibles para el mismo origen/destino.

---