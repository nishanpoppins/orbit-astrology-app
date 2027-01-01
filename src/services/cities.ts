export interface City { name: string; region: string; country: string; lat: number; lon: number; tz: string }

/** Built-in gazetteer for offline autocomplete. A production build can swap
 *  this for a geocoding API behind searchCities() without UI changes. */
export const CITIES: City[] = [
  ['Kollam', 'Kerala', 'India', 8.8932, 76.6141, 'Asia/Kolkata'],
  ['Pathanamthitta', 'Kerala', 'India', 9.2648, 76.7870, 'Asia/Kolkata'],
  ['Idukki', 'Kerala', 'India', 9.8496, 76.9681, 'Asia/Kolkata'],
  ['Malappuram', 'Kerala', 'India', 11.0510, 76.0711, 'Asia/Kolkata'],
  ['Wayanad', 'Kerala', 'India', 11.6854, 76.1320, 'Asia/Kolkata'],
  ['Kasaragod', 'Kerala', 'India', 12.4996, 74.9869, 'Asia/Kolkata'],
  ['Guruvayur', 'Kerala', 'India', 10.5945, 76.0402, 'Asia/Kolkata'],
  ['Palakkad Town', 'Kerala', 'India', 10.7867, 76.6548, 'Asia/Kolkata'],
  ['Thalassery', 'Kerala', 'India', 11.7480, 75.4899, 'Asia/Kolkata'],
  ['Kottayam Town', 'Kerala', 'India', 9.5916, 76.5222, 'Asia/Kolkata'],
  ['Kochi', 'Kerala', 'India', 9.9312, 76.2673, 'Asia/Kolkata'],
  ['Thiruvananthapuram', 'Kerala', 'India', 8.5241, 76.9366, 'Asia/Kolkata'],
  ['Kozhikode', 'Kerala', 'India', 11.2588, 75.7804, 'Asia/Kolkata'],
  ['Thrissur', 'Kerala', 'India', 10.5276, 76.2144, 'Asia/Kolkata'],
  ['Kannur', 'Kerala', 'India', 11.8745, 75.3704, 'Asia/Kolkata'],
  ['Palakkad', 'Kerala', 'India', 10.7867, 76.6548, 'Asia/Kolkata'],
  ['Kottayam', 'Kerala', 'India', 9.5916, 76.5222, 'Asia/Kolkata'],
  ['Alappuzha', 'Kerala', 'India', 9.4981, 76.3388, 'Asia/Kolkata'],
  ['Mumbai', 'Maharashtra', 'India', 19.076, 72.8777, 'Asia/Kolkata'],
  ['Delhi', 'Delhi', 'India', 28.6139, 77.209, 'Asia/Kolkata'],
  ['Bengaluru', 'Karnataka', 'India', 12.9716, 77.5946, 'Asia/Kolkata'],
  ['Chennai', 'Tamil Nadu', 'India', 13.0827, 80.2707, 'Asia/Kolkata'],
  ['Hyderabad', 'Telangana', 'India', 17.385, 78.4867, 'Asia/Kolkata'],
  ['Kolkata', 'West Bengal', 'India', 22.5726, 88.3639, 'Asia/Kolkata'],
  ['Pune', 'Maharashtra', 'India', 18.5204, 73.8567, 'Asia/Kolkata'],
  ['Ahmedabad', 'Gujarat', 'India', 23.0225, 72.5714, 'Asia/Kolkata'],
  ['Jaipur', 'Rajasthan', 'India', 26.9124, 75.7873, 'Asia/Kolkata'],
  ['Lucknow', 'Uttar Pradesh', 'India', 26.8467, 80.9462, 'Asia/Kolkata'],
  ['Dubai', 'Dubai', 'UAE', 25.2048, 55.2708, 'Asia/Dubai'],
  ['Abu Dhabi', 'Abu Dhabi', 'UAE', 24.4539, 54.3773, 'Asia/Dubai'],
  ['Doha', 'Doha', 'Qatar', 25.2854, 51.531, 'Asia/Qatar'],
  ['Riyadh', 'Riyadh', 'Saudi Arabia', 24.7136, 46.6753, 'Asia/Riyadh'],
  ['Muscat', 'Muscat', 'Oman', 23.588, 58.3829, 'Asia/Muscat'],
  ['Kuwait City', 'Capital', 'Kuwait', 29.3759, 47.9774, 'Asia/Kuwait'],
  ['Singapore', 'Singapore', 'Singapore', 1.3521, 103.8198, 'Asia/Singapore'],
  ['Kuala Lumpur', 'Kuala Lumpur', 'Malaysia', 3.139, 101.6869, 'Asia/Kuala_Lumpur'],
  ['London', 'England', 'United Kingdom', 51.5074, -0.1278, 'Europe/London'],
  ['Dublin', 'Leinster', 'Ireland', 53.3498, -6.2603, 'Europe/Dublin'],
  ['Paris', 'Île-de-France', 'France', 48.8566, 2.3522, 'Europe/Paris'],
  ['Berlin', 'Berlin', 'Germany', 52.52, 13.405, 'Europe/Berlin'],
  ['Amsterdam', 'North Holland', 'Netherlands', 52.3676, 4.9041, 'Europe/Amsterdam'],
  ['Zurich', 'Zurich', 'Switzerland', 47.3769, 8.5417, 'Europe/Zurich'],
  ['Toronto', 'Ontario', 'Canada', 43.6532, -79.3832, 'America/Toronto'],
  ['Vancouver', 'British Columbia', 'Canada', 49.2827, -123.1207, 'America/Vancouver'],
  ['New York', 'New York', 'United States', 40.7128, -74.006, 'America/New_York'],
  ['Chicago', 'Illinois', 'United States', 41.8781, -87.6298, 'America/Chicago'],
  ['Houston', 'Texas', 'United States', 29.7604, -95.3698, 'America/Chicago'],
  ['Los Angeles', 'California', 'United States', 34.0522, -118.2437, 'America/Los_Angeles'],
  ['San Francisco', 'California', 'United States', 37.7749, -122.4194, 'America/Los_Angeles'],
  ['Sydney', 'New South Wales', 'Australia', -33.8688, 151.2093, 'Australia/Sydney'],
  ['Melbourne', 'Victoria', 'Australia', -37.8136, 144.9631, 'Australia/Melbourne'],
  ['Auckland', 'Auckland', 'New Zealand', -36.8485, 174.7633, 'Pacific/Auckland'],
  ['Colombo', 'Western', 'Sri Lanka', 6.9271, 79.8612, 'Asia/Colombo'],
  ['Dhaka', 'Dhaka', 'Bangladesh', 23.8103, 90.4125, 'Asia/Dhaka'],
  ['Kathmandu', 'Bagmati', 'Nepal', 27.7172, 85.324, 'Asia/Kathmandu'],
].map(([name, region, country, lat, lon, tz]) => ({
  name: name as string, region: region as string, country: country as string,
  lat: lat as number, lon: lon as number, tz: tz as string,
}));

export function searchCities(query: string): City[] {
  const q = query.trim().toLowerCase();
  if (!q) return CITIES.slice(0, 6);
  return CITIES.filter((c) =>
    `${c.name} ${c.region} ${c.country}`.toLowerCase().includes(q)).slice(0, 8);
}
export const cityLabel = (c: City) => `${c.name}, ${c.region}, ${c.country}`;
