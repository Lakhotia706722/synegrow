import { type ServiceType } from "./service";

export interface DeliveryZone {
  id: string;
  hubId: string;
  name: string;
  pincodes: string[];
  serviceTypes: ServiceType[];
}
