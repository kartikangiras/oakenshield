const nf = new Intl.NumberFormat('en-US');

export const num = (n: number) => nf.format(n);
export const pct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
