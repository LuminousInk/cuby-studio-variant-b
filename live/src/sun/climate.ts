// NOAA NCEI, U.S. station USW00093134. The two records have different periods.
// Temperature: https://www.ncei.noaa.gov/sites/default/files/2025-02/nrmavg.txt
// Sunshine: https://www.ncei.noaa.gov/sites/default/files/2024-11/pctpos23.txt
export const LOCAL_CLIMATE = import.meta.env.CUBY_PUBLIC ? null : {
  station: 'Los Angeles Downtown',
  temperaturePeriod: '1991–2020',
  sunshinePeriod: '1965–1977',
  temperatureF: [58.4, 59, 61.1, 63.6, 65.9, 69.3, 73.3, 74.7, 73.6, 69.3, 63, 57.8],
  sunshinePercent: [69, 70, 70, 78, 63, 63, 82, 85, 74, 74, 70, 71],
}
