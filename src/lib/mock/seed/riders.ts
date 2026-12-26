import { type Rider, type VehicleType, type RiderStatus } from "@/lib/types";
import { type SeededRng } from "../random";
import { HUBS } from "./geography";

const FIRST_NAMES = [
  "Amit", "Suresh", "Rajesh", "Deepak", "Manoj", "Anil", "Ravi", "Sunil",
  "Vijay", "Ramesh", "Ashok", "Mukesh", "Ajay", "Sanjay", "Dinesh",
  "Prakash", "Ganesh", "Santosh", "Nitin", "Rohit", "Vishal", "Sachin",
  "Kiran", "Mahesh", "Yogesh", "Pankaj", "Gaurav", "Rakesh", "Naveen", "Vinod",
];

const LAST_NAMES = [
  "Kumar", "Singh", "Sharma", "Verma", "Yadav", "Gupta", "Patel", "Jha",
  "Mishra", "Pandey", "Shah", "Thakur", "Reddy", "Nair", "Das",
  "Chauhan", "Rathore", "Tiwari", "Dubey", "Soni",
];

export function generateRiders(rng: SeededRng): Rider[] {
  const riders: Rider[] = [];
  let counter = 0;

  for (const hub of HUBS) {
    const ridersPerHub = rng.int(4, 6);
    for (let i = 0; i < ridersPerHub; i++) {
      counter++;
      const id = `RDR-${String(counter).padStart(4, "0")}`;
      const firstName = rng.pick(FIRST_NAMES);
      const lastName = rng.pick(LAST_NAMES);

      const vehicles: VehicleType[] = ["bike", "bike", "scooter", "scooter", "van"];
      const statuses: { value: RiderStatus; weight: number }[] = [
        { value: "available", weight: 50 },
        { value: "busy", weight: 35 },
        { value: "offline", weight: 15 },
      ];

      riders.push({
        id,
        name: `${firstName} ${lastName}`,
        phone: `+91${rng.int(7000000000, 9999999999)}`,
        vehicleType: rng.pick(vehicles),
        hubId: hub.id,
        status: rng.weighted(statuses),
        currentLocation: {
          lat: hub.lat + rng.float(-0.015, 0.015),
          lng: hub.lng + rng.float(-0.015, 0.015),
        },
        rating: Math.round((rng.float(3.5, 5.0) + Number.EPSILON) * 10) / 10,
        deliveriesToday: rng.int(0, 12),
        earningsToday: rng.int(200, 2500) * 100,
      });
    }
  }

  return riders;
}
