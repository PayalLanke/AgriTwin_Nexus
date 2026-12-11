/** Print a farm metadata summary without placeholder satellite, risk, or yield values. */
const escapeHtml = (value) => String(value ?? '—').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));

export const generateDigitalTwinReport = (farm) => {
  if (!farm) return;
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups in your browser to print the farm summary.');
    return;
  }
  const rows = [
    ['Farm name', farm.farmName],
    ['Selected crop', farm.farmerConfirmedCrop || farm.farmer_confirmed_crop || farm.farmerSelectedCrop || farm.cropType],
    ['Crop result status', farm.cropPredictionStatus || farm.crop_prediction_status || 'Not checked'],
    ['Planting date', farm.sowingDate],
    ['Area (hectares)', farm.areaHectares],
    ['Area (acres)', farm.areaAcres],
    ['Latitude', farm.latitude],
    ['Longitude', farm.longitude]
  ];
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Farm summary</title>
    <style>body{font:16px Arial,sans-serif;margin:32px;color:#123}h1{color:#166534}table{border-collapse:collapse;width:100%}td{padding:10px;border-bottom:1px solid #ddd}td:first-child{color:#64748b;width:35%}</style>
    </head><body><h1>AgriTwin farm summary</h1><table>${rows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join('')}</table>
    <p>Crop health, pest risk, and yield figures are not included unless verified data is available.</p><script>window.onload=()=>window.print()</script></body></html>`);
  printWindow.document.close();
};
