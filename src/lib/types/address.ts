export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pinCode: string;
  lat: number;
  lng: number;
  landmark?: string;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}
