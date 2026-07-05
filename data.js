export async function loadData() {
  try {
    const medalsData = await d3.csv('preprocessed_data.csv');
    const gdpData = await d3.csv('gdp.csv');
    const geoJSON = await d3.json('countries.geojson'); // Load GeoJSON file
    return { medalsData, gdpData, geoJSON };
  } catch (error) {
    console.error("Error loading data:", error);
    return { medalsData: null, gdpData: null, geoJSON: null };
  }
}
