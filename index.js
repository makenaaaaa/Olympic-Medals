import { loadData } from './data.js';

async function createBarChart() {
  const { medalsData } = await loadData();

  // Filter for 2020 and aggregate medal counts
  const filteredData = medalsData.filter(d => d.year == '2020');
  const aggregatedData = d3.rollup(
    filteredData,
    v => d3.sum(v, d => +d.medal),
    d => d.target
  );

  const barChartData = Array.from(aggregatedData, ([target, medalCount]) => ({
    target, medalCount
  })).sort((a, b) => b.medalCount - a.medalCount).slice(0, 20);

  const width = 800, height = 400, margin = { top: 20, right: 30, bottom: 100, left: 70 };

  const svg = d3.select("#bar-chart").append("svg")
    .attr("width", width)
    .attr("height", height);

  const x = d3.scaleBand()
    .domain(barChartData.map(d => d.target))
    .range([margin.left, width - margin.right])
    .padding(0.1);

  const y = d3.scaleLinear()
    .domain([0, d3.max(barChartData, d => d.medalCount)])
    .range([height - margin.bottom, margin.top]);

  svg.selectAll("rect")
    .data(barChartData)
    .enter().append("rect")
    .attr("x", d => x(d.target))
    .attr("y", d => y(d.medalCount))
    .attr("width", x.bandwidth())
    .attr("height", d => y(0) - y(d.medalCount))
    .attr("fill", "steelblue");

  svg.append("g")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x))
    .selectAll("text")
    .attr("transform", "rotate(-45)")
    .style("text-anchor", "end");

  svg.append("g")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y));
}

async function createScatterplot() {
  const { medalsData, gdpData } = await loadData();

  const filteredMedalsData = medalsData.filter(d => d.year == '2020');
  const aggregatedMedalsData = d3.rollup(
    filteredMedalsData,
    v => d3.sum(v, d => +d.medal),
    d => d.target
  );

  const medalCounts = Array.from(aggregatedMedalsData, ([country, medalCount]) => ({
    country, medalCount
  }));

  const scatterData = medalCounts.map(d => {
    const gdpEntry = gdpData.find(g => g['Country Code'] === d.country);
    return {
      country: d.country,
      medalCount: d.medalCount,
      gdp: gdpEntry ? +gdpEntry['2020'] : null
    };
  }).filter(d => d.gdp !== null && d.country && d.medalCount);

  const width = 800, height = 600, margin = { top: 20, right: 30, bottom: 50, left: 70 };

  const svg = d3.select("#scatterplot").append("svg")
    .attr("width", width)
    .attr("height", height);

  const x = d3.scaleLog()
    .domain([d3.min(scatterData, d => d.gdp), d3.max(scatterData, d => d.gdp)])
    .range([margin.left, width - margin.right]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(scatterData, d => d.medalCount)])
    .range([height - margin.bottom, margin.top]);

  // Create a tooltip
  const tooltip = d3.select("body").append("div")
    .style("position", "absolute")
    .style("background-color", "white")
    .style("border", "1px solid black")
    .style("border-radius", "5px")
    .style("padding", "10px")
    .style("opacity", 0);

  // Add circles with interaction
  svg.selectAll("circle")
    .data(scatterData)
    .enter().append("circle")
    .attr("cx", d => x(d.gdp))
    .attr("cy", d => y(d.medalCount))
    .attr("r", 5)
    .attr("fill", "steelblue")
    .on("mouseover", (event, d) => {
      if (!d.country || !d.gdp || !d.medalCount) return;
      tooltip.transition().duration(200).style("opacity", 1);
      tooltip.html(`
        <strong>Country:</strong> ${d.country}<br>
        <strong>Medal Count:</strong> ${d.medalCount}<br>
        <strong>GDP:</strong> $${d.gdp.toLocaleString()}
      `)
      .style("left", (event.pageX + 10) + "px")
      .style("top", (event.pageY - 20) + "px");
    })
    .on("mousemove", event => {
      tooltip.style("left", (event.pageX + 10) + "px")
             .style("top", (event.pageY - 20) + "px");
    })
    .on("mouseout", () => tooltip.transition().duration(200).style("opacity", 0));

  svg.append("g")
    .attr("transform", `translate(0,${height - margin.bottom})`)
    .call(d3.axisBottom(x).ticks(10, ".0s"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 40)
    .attr("fill", "black")
    .text("GDP (Log Scale)");

  svg.append("g")
    .attr("transform", `translate(${margin.left},0)`)
    .call(d3.axisLeft(y))
    .append("text")
    .attr("x", -40)
    .attr("y", height / 2)
    .attr("fill", "black")
    .text("Medal Count");
}

async function createChoroplethMap() {
  const { medalsData, gdpData, geoJSON } = await loadData();

  // Check if GeoJSON was loaded successfully
  if (!geoJSON) {
    console.error("GeoJSON data could not be loaded.");
    return;
  }

  // Enrich GeoJSON with medal count and GDP
  const enrichedGeoJSON = geoJSON.features.map(feature => {
    const countryCode = feature.properties.ISO_A3; // Match by ISO_A3
    const gdpEntry = gdpData.find(g => g['Country Code'] === countryCode);
    const medalCount = medalsData
      .filter(d => d.target === countryCode && d.year == '2020')
      .reduce((sum, d) => sum + +d.medal, 0);
  
    return {
      ...feature,
      properties: {
        ...feature.properties,
        gdp: gdpEntry ? +gdpEntry['2020'] : null,
        medalCount: medalCount || 0,
      },
    };
  });  

  // Define dimensions
  const width = 1000, height = 600;

  // Create a map projection
  const projection = d3.geoNaturalEarth1()
    .scale(160)
    .translate([width / 2, height / 2]);
  const path = d3.geoPath().projection(projection);

  // Define bivariate color scale
  const colorScale = (medal, gdp) => {
    const medalNorm = Math.min(medal / 50, 1); // Normalize medal count (adjust max as needed)
    const gdpNorm = Math.min(Math.log10(gdp || 1) / 12, 1); // Normalize GDP (log scale)
    return d3.interpolateRgbBasis([
      "#e8e8e8", // low-low
      "#99d8c9", // low-mid
      "#2ca25f", // low-high
      "#fdcc8a", // mid-low
      "#fc8d59", // mid-mid
      "#d7301f"  // high-high
    ])(medalNorm * 0.5 + gdpNorm * 0.5);
  };

  // Create SVG container
  const svg = d3.select("#choropleth").append("svg")
    .attr("width", width)
    .attr("height", height);

  // Draw map
  svg.selectAll("path")
    .data(enrichedGeoJSON)
    .enter().append("path")
    .attr("d", path)
    .attr("fill", d => {
      const { gdp, medalCount } = d.properties;
      return colorScale(medalCount, gdp);
    })
    .attr("stroke", "#000")
    .attr("stroke-width", 0.5)
    .on("mouseover", (event, d) => {
      const { ADMIN, gdp, medalCount } = d.properties; // Use ADMIN for the country name
      d3.select("#tooltip")
        .style("opacity", 1)
        .html(`
          <strong>Country:</strong> ${ADMIN || "Unknown"}<br>
          <strong>Medal Count:</strong> ${medalCount}<br>
          <strong>GDP:</strong> ${gdp ? `$${gdp.toLocaleString()}` : "N/A"}
        `)
        .style("left", `${event.pageX + 10}px`)
        .style("top", `${event.pageY - 20}px`);
    })    
    .on("mousemove", event => {
      d3.select("#tooltip")
        .style("left", `${event.pageX + 10}px`)
        .style("top", `${event.pageY - 20}px`);
    })
    .on("mouseout", () => {
      d3.select("#tooltip").style("opacity", 0);
    });
}

function createLegend() {
  const width = 400; // Increased width
  const height = 200; // Increased height
  const legendSize = 40; // Adjust grid square size
  const rows = 3; // Levels for Medal Count
  const cols = 3; // Levels for GDP

  // Create a separate container for the legend
  const svg = d3.select("#choropleth").append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("margin-top", "20px"); // Add spacing between the map and legend

  // Bivariate color scale
  const colorScale = (medal, gdp) => {
    const medalNorm = medal / 50; // Normalize medal count
    const gdpNorm = Math.log10(gdp || 1) / 12; // Normalize GDP (log scale)
    return d3.interpolateRgbBasis([
      "#e8e8e8", // low-low
      "#99d8c9", // low-mid
      "#2ca25f", // low-high
      "#fdcc8a", // mid-low
      "#fc8d59", // mid-mid
      "#d7301f"  // high-high
    ])(medalNorm * 0.5 + gdpNorm * 0.5);
  };

  // Draw legend grid
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * legendSize + 100; // Adjust x-offset
      const y = row * legendSize + 50; // Adjust y-offset

      const medalValue = (row / (rows - 1)) * 50; // Adjust max medals
      const gdpValue = Math.pow(10, (col / (cols - 1)) * 4 + 9); // Adjust GDP range

      svg.append("rect")
        .attr("x", x)
        .attr("y", y)
        .attr("width", legendSize)
        .attr("height", legendSize)
        .attr("fill", colorScale(medalValue, gdpValue));
    }
  }

  // Add GDP labels (horizontal, rotated, positioned above the grid)
  const gdpLabels = ["Low GDP", "Mid GDP", "High GDP"];
  gdpLabels.forEach((label, index) => {
    svg.append("text")
      .attr("x", index * legendSize + 120) // Centered above each column
      .attr("y", 40) // Position lower than the title but above the grid
      .attr("text-anchor", "middle") // Align text to the center of the column
      .attr("font-size", "12px")
      .attr("transform", `rotate(-45, ${index * legendSize + 120}, 40)`) // Rotate around new vertical position
      .text(label);
  });

  // Add Medal Count labels (vertical)
  const medalLabels = ["Low Medals", "Mid Medals", "High Medals"];
  medalLabels.forEach((label, index) => {
    svg.append("text")
      .attr("x", 80) // Left of grid
      .attr("y", index * legendSize + 70) // Align with rows
      .attr("text-anchor", "end")
      .attr("font-size", "12px")
      .text(label);
  });

  // Add legend title
  svg.append("text")
    .attr("x", width / 2) // Center the title
    .attr("y", 15) // Move the title higher
    .attr("text-anchor", "middle")
    .attr("font-size", "14px")
    .attr("font-weight", "bold")
    .text("Bivariate Legend");

}

// Create visualizations
createBarChart();
createScatterplot();
createChoroplethMap();
createLegend();