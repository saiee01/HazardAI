export interface IndianStateEmergencyProfile {
  id: string;
  name: string;
  type: 'National' | 'State' | 'Union Territory';
  sdmaName: string;
  sdmaShort: string;
  sdmaUrl: string;
  hazardFocus: string;
  aliases?: string[];
}

export const INDIA_STATES_EMERGENCY: IndianStateEmergencyProfile[] = [
  {
    id: 'all_india',
    name: 'All India (National)',
    type: 'National',
    sdmaName: 'National Disaster Management Authority (NDMA)',
    sdmaShort: 'NDMA',
    sdmaUrl: 'https://ndma.gov.in',
    hazardFocus: 'Pan-India multi-hazard coordination across all 28 States & 8 Union Territories',
  },
  // 28 States
  { id: 'andhra_pradesh', name: 'Andhra Pradesh', type: 'State', sdmaName: 'Andhra Pradesh State Disaster Management Authority', sdmaShort: 'APSDMA', sdmaUrl: 'https://apsdma.ap.gov.in', hazardFocus: 'Cyclones, floods, heatwaves, coastal landslides' },
  { id: 'arunachal_pradesh', name: 'Arunachal Pradesh', type: 'State', sdmaName: 'Arunachal Pradesh State Disaster Management Authority', sdmaShort: 'APSDMA', sdmaUrl: 'https://sdma.arunachal.gov.in', hazardFocus: 'Himalayan landslides, flash floods, forest fires' },
  { id: 'assam', name: 'Assam', type: 'State', sdmaName: 'Assam State Disaster Management Authority', sdmaShort: 'ASDMA', sdmaUrl: 'https://asdma.gov.in', hazardFocus: 'Brahmaputra floods, hill landslides, seismic risk' },
  { id: 'bihar', name: 'Bihar', type: 'State', sdmaName: 'Bihar State Disaster Management Authority', sdmaShort: 'BSDMA', sdmaUrl: 'https://bsdma.org', hazardFocus: 'Riverine floods, lightning, heatwaves' },
  { id: 'chhattisgarh', name: 'Chhattisgarh', type: 'State', sdmaName: 'Chhattisgarh State Disaster Management Authority', sdmaShort: 'CGSDMA', sdmaUrl: 'https://revenue.cg.nic.in', hazardFocus: 'Forest wildfires, seasonal flooding, heatwaves' },
  { id: 'goa', name: 'Goa', type: 'State', sdmaName: 'Goa State Disaster Management Authority', sdmaShort: 'GSDMA', sdmaUrl: 'https://sdma.goa.gov.in', hazardFocus: 'Western Ghats landslides, coastal flooding' },
  { id: 'gujarat', name: 'Gujarat', type: 'State', sdmaName: 'Gujarat State Disaster Management Authority', sdmaShort: 'GSDMA', sdmaUrl: 'https://gsdma.org', hazardFocus: 'Cyclones, heatwaves, industrial & seismic hazards' },
  { id: 'haryana', name: 'Haryana', type: 'State', sdmaName: 'Haryana State Disaster Management Authority', sdmaShort: 'HSDMA', sdmaUrl: 'https://revenueharyana.gov.in', hazardFocus: 'Heatwaves, urban flooding, agricultural fires' },
  { id: 'himachal_pradesh', name: 'Himachal Pradesh', type: 'State', sdmaName: 'Himachal Pradesh State Disaster Management Authority', sdmaShort: 'HPSDMA', sdmaUrl: 'https://hpsdma.nic.in', hazardFocus: 'Himalayan landslides, cloudbursts, forest fires' },
  { id: 'jharkhand', name: 'Jharkhand', type: 'State', sdmaName: 'Jharkhand State Disaster Management Authority', sdmaShort: 'JSDMA', sdmaUrl: 'https://disaster.jharkhand.gov.in', hazardFocus: 'Forest fires, lightning, drought' },
  { id: 'karnataka', name: 'Karnataka', type: 'State', sdmaName: 'Karnataka State Natural Disaster Monitoring Centre', sdmaShort: 'KSNDMC', sdmaUrl: 'https://ksndmc.org', hazardFocus: 'Western Ghats landslides, floods, forest fires' },
  { id: 'kerala', name: 'Kerala', type: 'State', sdmaName: 'Kerala State Disaster Management Authority', sdmaShort: 'KSDMA', sdmaUrl: 'https://sdma.kerala.gov.in', hazardFocus: 'Monsoon landslides, mudslides, flash floods' },
  { id: 'madhya_pradesh', name: 'Madhya Pradesh', type: 'State', sdmaName: 'Madhya Pradesh State Disaster Management Authority', sdmaShort: 'MPSDMA', sdmaUrl: 'https://mpsdma.mp.gov.in', hazardFocus: 'Forest wildfires, floods, heatwaves' },
  { id: 'maharashtra', name: 'Maharashtra', type: 'State', sdmaName: 'Maharashtra State Disaster Management Authority', sdmaShort: 'MSDMA', sdmaUrl: 'https://rfd.maharashtra.gov.in', hazardFocus: 'Sahyadri/Western Ghats landslides, floods, wildfires' },
  { id: 'manipur', name: 'Manipur', type: 'State', sdmaName: 'Manipur State Disaster Management Authority', sdmaShort: 'MSDMA', sdmaUrl: 'https://manipur.gov.in', hazardFocus: 'Hill landslides, forest fires, flash floods' },
  { id: 'meghalaya', name: 'Meghalaya', type: 'State', sdmaName: 'Meghalaya State Disaster Management Authority', sdmaShort: 'MSDMA', sdmaUrl: 'https://msdma.gov.in', hazardFocus: 'Extreme rainfall landslides, flash floods' },
  { id: 'mizoram', name: 'Mizoram', type: 'State', sdmaName: 'Mizoram State Disaster Management Authority', sdmaShort: 'MSDMA', sdmaUrl: 'https://dmr.mizoram.gov.in', hazardFocus: 'Slope landslides, forest fires, cyclones' },
  { id: 'nagaland', name: 'Nagaland', type: 'State', sdmaName: 'Nagaland State Disaster Management Authority', sdmaShort: 'NSDMA', sdmaUrl: 'https://nsdma.nagaland.gov.in', hazardFocus: 'Hill landslides, wildfires, seismic risk' },
  { id: 'odisha', name: 'Odisha', type: 'State', sdmaName: 'Odisha State Disaster Management Authority', sdmaShort: 'OSDMA', sdmaUrl: 'https://osdma.org', hazardFocus: 'Cyclones, floods, forest fires, heatwaves', aliases: ['Orissa'] },
  { id: 'punjab', name: 'Punjab', type: 'State', sdmaName: 'Punjab State Disaster Management Authority', sdmaShort: 'PSDMA', sdmaUrl: 'https://revenue.punjab.gov.in', hazardFocus: 'Riverine flooding, heatwaves, seasonal fires' },
  { id: 'rajasthan', name: 'Rajasthan', type: 'State', sdmaName: 'Rajasthan State Disaster Management Authority', sdmaShort: 'RSDMA', sdmaUrl: 'https://dmrelief.rajasthan.gov.in', hazardFocus: 'Extreme heatwaves, wildfires, Aravalli slope risk' },
  { id: 'sikkim', name: 'Sikkim', type: 'State', sdmaName: 'Sikkim State Disaster Management Authority', sdmaShort: 'SSDMA', sdmaUrl: 'https://ssdma.nic.in', hazardFocus: 'Eastern Himalayan landslides, GLOFs, cloudbursts' },
  { id: 'tamil_nadu', name: 'Tamil Nadu', type: 'State', sdmaName: 'Tamil Nadu State Disaster Management Authority', sdmaShort: 'TNSDMA', sdmaUrl: 'https://tnsdma.tn.gov.in', hazardFocus: 'Nilgiri landslides, cyclones, coastal floods' },
  { id: 'telangana', name: 'Telangana', type: 'State', sdmaName: 'Telangana State Disaster Management Authority', sdmaShort: 'TSDMA', sdmaUrl: 'https://fire.telangana.gov.in', hazardFocus: 'Heatwaves, floods, forest wildfires' },
  { id: 'tripura', name: 'Tripura', type: 'State', sdmaName: 'Tripura State Disaster Management Authority', sdmaShort: 'TSDMA', sdmaUrl: 'https://tdma.tripura.gov.in', hazardFocus: 'Floods, hill landslides, cyclones' },
  { id: 'uttar_pradesh', name: 'Uttar Pradesh', type: 'State', sdmaName: 'Uttar Pradesh State Disaster Management Authority', sdmaShort: 'UPSDMA', sdmaUrl: 'https://upsdma.up.nic.in', hazardFocus: 'Floods, heatwaves, Terai wildfires' },
  { id: 'uttarakhand', name: 'Uttarakhand', type: 'State', sdmaName: 'Uttarakhand State Disaster Management Authority', sdmaShort: 'USDMA', sdmaUrl: 'https://usdma.uk.gov.in', hazardFocus: 'Himalayan landslides, cloudbursts, forest fires', aliases: ['Uttaranchal'] },
  { id: 'west_bengal', name: 'West Bengal', type: 'State', sdmaName: 'West Bengal Disaster Management Authority', sdmaShort: 'WBDMA', sdmaUrl: 'https://wbdmd.gov.in', hazardFocus: 'Darjeeling landslides, cyclones, river floods' },
  // 8 Union Territories
  { id: 'andaman_nicobar', name: 'Andaman & Nicobar Islands', type: 'Union Territory', sdmaName: 'Andaman & Nicobar UT Disaster Management', sdmaShort: 'ANDMA', sdmaUrl: 'https://andaman.gov.in', hazardFocus: 'Cyclones, tsunamis, coastal landslides', aliases: ['Andaman and Nicobar Islands'] },
  { id: 'chandigarh', name: 'Chandigarh', type: 'Union Territory', sdmaName: 'Chandigarh UT Disaster Management Authority', sdmaShort: 'CDMA', sdmaUrl: 'https://chandigarh.gov.in', hazardFocus: 'Urban flooding, heatwaves, regional fires' },
  { id: 'dadra_nagar_haveli', name: 'Dadra & Nagar Haveli and Daman & Diu', type: 'Union Territory', sdmaName: 'DNH & DD Disaster Management Authority', sdmaShort: 'DDMA', sdmaUrl: 'https://dnh.gov.in', hazardFocus: 'Coastal flooding, cyclones, industrial hazards', aliases: ['Dadra and Nagar Haveli and Daman and Diu'] },
  { id: 'delhi', name: 'Delhi (NCT)', type: 'Union Territory', sdmaName: 'Delhi Disaster Management Authority', sdmaShort: 'DDMA', sdmaUrl: 'https://ddma.delhi.gov.in', hazardFocus: 'Heatwaves, urban flooding, structural fires', aliases: ['Delhi', 'New Delhi', 'NCT of Delhi'] },
  { id: 'jammu_kashmir', name: 'Jammu & Kashmir', type: 'Union Territory', sdmaName: 'Jammu & Kashmir Disaster Management Authority', sdmaShort: 'JKDMA', sdmaUrl: 'https://jksdma.jk.gov.in', hazardFocus: 'Mountain landslides, avalanches, forest fires', aliases: ['Jammu and Kashmir'] },
  { id: 'ladakh', name: 'Ladakh', type: 'Union Territory', sdmaName: 'Ladakh UT Disaster Management Authority', sdmaShort: 'LDMA', sdmaUrl: 'https://ladakh.nic.in', hazardFocus: 'Cloudbursts, flash floods, high-altitude landslides' },
  { id: 'lakshadweep', name: 'Lakshadweep', type: 'Union Territory', sdmaName: 'Lakshadweep UT Disaster Management Authority', sdmaShort: 'LDMA', sdmaUrl: 'https://lakshadweep.gov.in', hazardFocus: 'Cyclones, storm surge, coastal erosion' },
  { id: 'puducherry', name: 'Puducherry', type: 'Union Territory', sdmaName: 'Puducherry UT Disaster Management Authority', sdmaShort: 'PDMA', sdmaUrl: 'https://puducherry.gov.in', hazardFocus: 'Cyclones, coastal flooding', aliases: ['Pondicherry'] },
];

export function matchIndianState(stateName?: string | null): IndianStateEmergencyProfile | null {
  if (!stateName) return null;
  const q = stateName.trim().toLowerCase();
  return (
    INDIA_STATES_EMERGENCY.find(s => {
      if (s.id === 'all_india') return false;
      if (s.name.toLowerCase() === q) return true;
      if (s.aliases?.some(a => a.toLowerCase() === q)) return true;
      if (q.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(q)) return true;
      return false;
    }) || null
  );
}
