import { apiClient } from './api';

export const satelliteService = {
  async getFarmObservation(farmId) {
    if (!farmId) throw new Error('Select a farm first.');
    const response = await apiClient.get(`/farms/${encodeURIComponent(farmId)}/satellite`);
    return response.data;
  }
};
