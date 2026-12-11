// Seasonal yield observations and a locally trained yield model are not
// configured, so no yield value or confidence score is fabricated.
export const yieldEngine = {
  async estimateYield() {
    return {
      status: 'unavailable',
      reason: 'A measured in-season crop time series and harvest labels are needed for a reliable yield estimate.',
      projectedYieldPerHa: null,
      totalYieldTons: null,
      confidenceLevel: null
    };
  }
};
