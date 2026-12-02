// Métricas para medir un modelo contra precios reales (todo en USD completos). Funciones puras.

// Metas con avisos reales: la referencia sin red (precio por m² típico del lugar) logra R² 0,78 y error 23 %
export const METAS = { r2_min: 0.75, error_pct_max: 25 };

export const UMBRAL_ACIERTO = 0.2; // una predicción «acierta» si queda a menos de 20 % del precio real

export function calcularMetricas(reales, predichos) {
  const n = reales.length;
  const promedioReal = reales.reduce((a, b) => a + b, 0) / n;
  let sumaErrorAbs = 0;
  let sumaErrorCuad = 0;
  let sumaTotal = 0;
  let sumaRelativa = 0;
  let aciertos = 0;

  reales.forEach((real, i) => {
    const error = predichos[i] - real;
    sumaErrorAbs += Math.abs(error);
    sumaErrorCuad += error * error;
    sumaTotal += (real - promedioReal) ** 2;
    sumaRelativa += Math.abs(error) / real;
    if (Math.abs(error) / real <= UMBRAL_ACIERTO) aciertos++;
  });

  const mae = Math.round(sumaErrorAbs / n);
  const mse = Math.round(sumaErrorCuad / n);
  return {
    n,
    mae,
    mse,
    rmse: Math.round(Math.sqrt(mse)),
    r2: Number((1 - sumaErrorCuad / sumaTotal).toFixed(4)),
    errorPct: Number(((mae / promedioReal) * 100).toFixed(2)),
    mapePct: Number(((sumaRelativa / n) * 100).toFixed(2)),
    aciertoPct: Number(((aciertos / n) * 100).toFixed(1)),
    promedioReal: Math.round(promedioReal),
  };
}
