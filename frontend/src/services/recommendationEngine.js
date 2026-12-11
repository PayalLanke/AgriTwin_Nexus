// Recommendations are now shown through the translated farmer guidance card.
// This placeholder remains for older imports but never returns fake dosages.
export const recommendationEngine = {
  async getAdvisories() {
    return {
      status: 'unavailable',
      reason: 'No confirmed soil test or validated crop health diagnosis is connected.',
      primaryAffectingFactor: null,
      advisories: []
    };
  }
};
