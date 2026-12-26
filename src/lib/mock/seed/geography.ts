import { type Hub, type DeliveryZone, type ServiceType } from "@/lib/types";

interface CityDef {
  name: string;
  state: string;
  lat: number;
  lng: number;
}

export const CITIES: CityDef[] = [
  { name: "Mumbai", state: "Maharashtra", lat: 19.076, lng: 72.8777 },
  { name: "Delhi", state: "Delhi", lat: 28.7041, lng: 77.1025 },
  { name: "Bangalore", state: "Karnataka", lat: 12.9716, lng: 77.5946 },
  { name: "Hyderabad", state: "Telangana", lat: 17.385, lng: 78.4867 },
  { name: "Chennai", state: "Tamil Nadu", lat: 13.0827, lng: 80.2707 },
  { name: "Pune", state: "Maharashtra", lat: 18.5204, lng: 73.8567 },
  { name: "Kolkata", state: "West Bengal", lat: 22.5726, lng: 88.3639 },
  { name: "Ahmedabad", state: "Gujarat", lat: 23.0225, lng: 72.5714 },
];

const ALL_SERVICES: ServiceType[] = ["instant", "sameDay", "nextDay", "onDemand"];
const INTRA_CITY: ServiceType[] = ["sameDay", "nextDay"];

interface HubDef {
  id: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  capacity: number;
  pincodes: string[];
}

const HUB_DEFS: HubDef[] = [
  // Mumbai (4 hubs)
  { id: "HUB-MUM01", name: "Andheri Hub", city: "Mumbai", address: "Andheri East, Mumbai", lat: 19.1197, lng: 72.8464, capacity: 8, pincodes: ["400069", "400058", "400059", "400093", "400072"] },
  { id: "HUB-MUM02", name: "Bandra Hub", city: "Mumbai", address: "Bandra West, Mumbai", lat: 19.0596, lng: 72.8295, capacity: 6, pincodes: ["400050", "400051", "400052", "400054"] },
  { id: "HUB-MUM03", name: "Powai Hub", city: "Mumbai", address: "Powai, Mumbai", lat: 19.1176, lng: 72.9060, capacity: 6, pincodes: ["400076", "400078", "400087"] },
  { id: "HUB-MUM04", name: "Navi Mumbai Hub", city: "Mumbai", address: "Vashi, Navi Mumbai", lat: 19.0771, lng: 72.9987, capacity: 5, pincodes: ["400703", "400705", "400706", "400614"] },

  // Delhi (4 hubs)
  { id: "HUB-DEL01", name: "Connaught Place Hub", city: "Delhi", address: "Connaught Place, New Delhi", lat: 28.6315, lng: 77.2167, capacity: 8, pincodes: ["110001", "110002", "110003", "110005"] },
  { id: "HUB-DEL02", name: "Dwarka Hub", city: "Delhi", address: "Dwarka, New Delhi", lat: 28.5921, lng: 77.0460, capacity: 6, pincodes: ["110075", "110077", "110078"] },
  { id: "HUB-DEL03", name: "Rohini Hub", city: "Delhi", address: "Rohini, New Delhi", lat: 28.7495, lng: 77.0565, capacity: 6, pincodes: ["110085", "110086", "110089"] },
  { id: "HUB-DEL04", name: "Noida Hub", city: "Delhi", address: "Sector 18, Noida", lat: 28.5700, lng: 77.3219, capacity: 5, pincodes: ["201301", "201303", "201304"] },

  // Bangalore (4 hubs)
  { id: "HUB-BLR01", name: "Koramangala Hub", city: "Bangalore", address: "Koramangala, Bangalore", lat: 12.9352, lng: 77.6245, capacity: 8, pincodes: ["560034", "560095", "560047"] },
  { id: "HUB-BLR02", name: "Whitefield Hub", city: "Bangalore", address: "Whitefield, Bangalore", lat: 12.9698, lng: 77.7500, capacity: 6, pincodes: ["560066", "560048", "560037"] },
  { id: "HUB-BLR03", name: "Indiranagar Hub", city: "Bangalore", address: "Indiranagar, Bangalore", lat: 12.9784, lng: 77.6408, capacity: 6, pincodes: ["560038", "560008", "560042"] },
  { id: "HUB-BLR04", name: "Electronic City Hub", city: "Bangalore", address: "Electronic City, Bangalore", lat: 12.8456, lng: 77.6603, capacity: 5, pincodes: ["560100", "560099", "560068"] },

  // Hyderabad (3 hubs)
  { id: "HUB-HYD01", name: "HITEC City Hub", city: "Hyderabad", address: "HITEC City, Hyderabad", lat: 17.4435, lng: 78.3772, capacity: 7, pincodes: ["500081", "500084", "500032"] },
  { id: "HUB-HYD02", name: "Banjara Hills Hub", city: "Hyderabad", address: "Banjara Hills, Hyderabad", lat: 17.4156, lng: 78.4347, capacity: 6, pincodes: ["500034", "500082", "500004"] },
  { id: "HUB-HYD03", name: "Secunderabad Hub", city: "Hyderabad", address: "Secunderabad, Hyderabad", lat: 17.4399, lng: 78.4983, capacity: 5, pincodes: ["500003", "500025", "500009"] },

  // Chennai (3 hubs)
  { id: "HUB-CHE01", name: "T. Nagar Hub", city: "Chennai", address: "T. Nagar, Chennai", lat: 13.0418, lng: 80.2341, capacity: 7, pincodes: ["600017", "600018", "600033"] },
  { id: "HUB-CHE02", name: "Anna Nagar Hub", city: "Chennai", address: "Anna Nagar, Chennai", lat: 13.0850, lng: 80.2101, capacity: 5, pincodes: ["600040", "600101", "600102"] },
  { id: "HUB-CHE03", name: "OMR Hub", city: "Chennai", address: "OMR, Chennai", lat: 12.9516, lng: 80.2355, capacity: 5, pincodes: ["600096", "600097", "600119"] },

  // Pune (3 hubs)
  { id: "HUB-PUN01", name: "Hinjewadi Hub", city: "Pune", address: "Hinjewadi, Pune", lat: 18.5912, lng: 73.7390, capacity: 6, pincodes: ["411057", "411033", "411045"] },
  { id: "HUB-PUN02", name: "Koregaon Park Hub", city: "Pune", address: "Koregaon Park, Pune", lat: 18.5362, lng: 73.8930, capacity: 5, pincodes: ["411001", "411036", "411006"] },
  { id: "HUB-PUN03", name: "Kharadi Hub", city: "Pune", address: "Kharadi, Pune", lat: 18.5530, lng: 73.9400, capacity: 5, pincodes: ["411014", "411028"] },

  // Kolkata (2 hubs)
  { id: "HUB-KOL01", name: "Salt Lake Hub", city: "Kolkata", address: "Salt Lake, Kolkata", lat: 22.5800, lng: 88.4150, capacity: 6, pincodes: ["700091", "700064", "700098", "700105"] },
  { id: "HUB-KOL02", name: "Park Street Hub", city: "Kolkata", address: "Park Street, Kolkata", lat: 22.5527, lng: 88.3521, capacity: 5, pincodes: ["700016", "700017", "700071"] },

  // Ahmedabad (2 hubs)
  { id: "HUB-AHM01", name: "SG Highway Hub", city: "Ahmedabad", address: "SG Highway, Ahmedabad", lat: 23.0300, lng: 72.5100, capacity: 6, pincodes: ["380015", "380054", "380059"] },
  { id: "HUB-AHM02", name: "Navrangpura Hub", city: "Ahmedabad", address: "Navrangpura, Ahmedabad", lat: 23.0369, lng: 72.5600, capacity: 5, pincodes: ["380009", "380006", "380014"] },
];

export const HUBS: Hub[] = HUB_DEFS.map((h) => ({
  id: h.id,
  name: h.name,
  city: h.city,
  address: h.address,
  lat: h.lat,
  lng: h.lng,
  activeRiders: 0,
  capacity: h.capacity,
}));

export const ZONES: DeliveryZone[] = HUB_DEFS.map((h) => ({
  id: `ZON-${h.id.replace("HUB-", "")}`,
  hubId: h.id,
  name: `${h.name} Zone`,
  pincodes: h.pincodes,
  serviceTypes: ALL_SERVICES,
}));

// All pincodes mapped to their hub and city
export interface PincodeEntry {
  pincode: string;
  hubId: string;
  city: string;
  state: string;
  serviceTypes: ServiceType[];
}

export const PINCODE_MAP: Map<string, PincodeEntry> = new Map();

for (const hubDef of HUB_DEFS) {
  const city = CITIES.find((c) => c.name === hubDef.city)!;
  for (const pc of hubDef.pincodes) {
    PINCODE_MAP.set(pc, {
      pincode: pc,
      hubId: hubDef.id,
      city: hubDef.city,
      state: city.state,
      serviceTypes: ALL_SERVICES,
    });
  }
}

// Cross-city pincodes only get nextDay
export function getServicesForRoute(
  pickupPincode: string,
  deliveryPincode: string,
): ServiceType[] {
  const pickup = PINCODE_MAP.get(pickupPincode);
  const delivery = PINCODE_MAP.get(deliveryPincode);

  if (!pickup || !delivery) return [];

  if (pickup.hubId === delivery.hubId) return ALL_SERVICES;
  if (pickup.city === delivery.city) return INTRA_CITY;
  return ["nextDay"];
}

export function getHubForPincode(pincode: string): Hub | undefined {
  const entry = PINCODE_MAP.get(pincode);
  if (!entry) return undefined;
  return HUBS.find((h) => h.id === entry.hubId);
}

export function getAllPincodes(): string[] {
  return [...PINCODE_MAP.keys()];
}
