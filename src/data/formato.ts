// Formatos en español de Colombia. Se usan en el servidor y en el navegador.
const fPesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const fNum = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const fNum2 = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const pesos = (n: number) => fPesos.format(Math.round(n)).replace(/\s/g, '');
export const num = (n: number) => fNum.format(n);
export const num2 = (n: number) => fNum2.format(n);
export const cantidad = (n: number, unidad: string) => (unidad === 'und' ? fNum.format(n) : fNum2.format(n));
