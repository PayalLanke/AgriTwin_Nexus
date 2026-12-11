/** Spectral index formulas. Call these only with measured satellite bands. */
export const calculateNDVI = (nir, red) => {
  const denominator = Number(nir) + Number(red);
  return denominator === 0 ? null : (Number(nir) - Number(red)) / denominator;
};

export const calculateNDRE = (nir, redEdge) => {
  const denominator = Number(nir) + Number(redEdge);
  return denominator === 0 ? null : (Number(nir) - Number(redEdge)) / denominator;
};

export const calculateEVI = (nir, red, blue) => {
  const denominator = Number(nir) + 6 * Number(red) - 7.5 * Number(blue) + 1;
  return denominator === 0 ? null : 2.5 * ((Number(nir) - Number(red)) / denominator);
};

export const calculateSAVI = (nir, red, L = 0.5) => {
  const denominator = Number(nir) + Number(red) + L;
  return denominator === 0 ? null : ((Number(nir) - Number(red)) / denominator) * (1 + L);
};

/** No synthetic reflectance or made-up seasonal trend is returned. */
export const getFarmIndicesAnalysis = () => ({
  status: 'unavailable',
  message: 'No measured satellite reflectance time series is connected for this farm.',
  current: null,
  growthSeries: []
});
