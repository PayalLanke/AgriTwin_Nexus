// A validated pest and disease model is not connected to this project yet.
// Never manufacture risk percentages from default NDVI, weather, or soil values.
export const riskEngine = {
  async evaluateFarmRisks() {
    return {
      status: 'unavailable',
      reason: 'No validated pest or disease model and labeled field observations are configured.',
      overallRiskScore: null,
      overallRiskLevel: null,
      diseases: []
    };
  }
};
