/**
 * FICTIONAL demo data for the expo. Every person, phone number, ID and
 * licence number here is made up. Demo credentials live only here and in README.
 */
import type { CarSize, FuelType, Transmission } from '../../common/enums';

const placeholder = (size: string, text: string) =>
  `https://placehold.co/${size}/png?text=${encodeURIComponent(text).replace(/%20/g, '+')}`;

export const carPhoto = (name: string) => placeholder('800x500', name);
export const docPhoto = (label: string) => placeholder('600x380', `FICTIONAL ${label}`);

export const DEMO_ADMIN = {
  username: 'operator',
  password: 'admin123',
  name: 'Booth Operator',
  /** Admin sign-in codes go here (dev without mail: printed in the main-api log). */
  email: 'operator@fleetline.test',
  role: 'operator' as const,
};

export const DEMO_USER = {
  email: 'demo@fleetline.test',
  password: 'demo1234',
  name: 'Demo Customer',
  phoneNumber: '+6281200000001',
  ktpNumber: '3171000000000001',
  simNumber: '000000000001',
};

/** Owner of the "already booked next weekend" reservation. Cannot log in. */
export const WALK_IN_USER = {
  email: 'walkin@fleetline.test',
  name: 'Walk-in Customer (demo)',
  phoneNumber: '+6281200000002',
};

export interface SeedCar {
  key: string;
  brand: string;
  model: string;
  year: number;
  licensePlate: string;
  color: string;
  size: CarSize;
  fuelType: FuelType;
  transmission: Transmission;
  seats: number;
  dailyPrice: number;
  depositAmount: number;
}

export const SEED_CARS: SeedCar[] = [
  // Two 7-seat automatic MPVs: one is pre-booked next weekend, the other stays free.
  { key: 'avanza', brand: 'Toyota', model: 'Avanza 1.5 G CVT', year: 2023, licensePlate: 'B 1101 FLT', color: 'White', size: 'mpv', fuelType: 'petrol', transmission: 'automatic', seats: 7, dailyPrice: 450_000, depositAmount: 1_000_000 },
  { key: 'xpander', brand: 'Mitsubishi', model: 'Xpander Ultimate CVT', year: 2024, licensePlate: 'B 1102 FLT', color: 'Silver', size: 'mpv', fuelType: 'petrol', transmission: 'automatic', seats: 7, dailyPrice: 500_000, depositAmount: 1_000_000 },
  { key: 'zenix', brand: 'Toyota', model: 'Kijang Innova Zenix Hybrid', year: 2024, licensePlate: 'B 1103 FLT', color: 'Black', size: 'mpv', fuelType: 'hybrid', transmission: 'automatic', seats: 7, dailyPrice: 900_000, depositAmount: 2_000_000 },
  { key: 'fortuner', brand: 'Toyota', model: 'Fortuner 2.4 VRZ', year: 2023, licensePlate: 'B 1104 FLT', color: 'Grey', size: 'suv', fuelType: 'diesel', transmission: 'automatic', seats: 7, dailyPrice: 1_200_000, depositAmount: 3_000_000 },
  { key: 'brio', brand: 'Honda', model: 'Brio Satya E', year: 2022, licensePlate: 'B 1105 FLT', color: 'Red', size: 'compact', fuelType: 'petrol', transmission: 'manual', seats: 5, dailyPrice: 300_000, depositAmount: 500_000 },
  { key: 'vios', brand: 'Toyota', model: 'Vios 1.5 G CVT', year: 2023, licensePlate: 'B 1106 FLT', color: 'Blue', size: 'sedan', fuelType: 'petrol', transmission: 'automatic', seats: 5, dailyPrice: 450_000, depositAmount: 1_000_000 },
  { key: 'ioniq5', brand: 'Hyundai', model: 'Ioniq 5 Signature', year: 2024, licensePlate: 'B 1107 FLT', color: 'White', size: 'suv', fuelType: 'electric', transmission: 'automatic', seats: 5, dailyPrice: 1_500_000, depositAmount: 5_000_000 },
  { key: 'hiace', brand: 'Toyota', model: 'HiAce Premio', year: 2022, licensePlate: 'B 1108 FLT', color: 'White', size: 'van', fuelType: 'diesel', transmission: 'manual', seats: 14, dailyPrice: 1_800_000, depositAmount: 3_000_000 },
];

/** Driver app logins: username below, password SEED_DRIVER_PASSWORD for all. */
export const SEED_DRIVERS = [
  { name: 'Agus Prasetyo', username: 'agus', phoneNumber: '+6281200000101', licenseNumber: '990000000101' },
  { name: 'Dewi Anggraini', username: 'dewi', phoneNumber: '+6281200000102', licenseNumber: '990000000102' },
  { name: 'Yusuf Ramadhan', username: 'yusuf', phoneNumber: '+6281200000103', licenseNumber: '990000000103' },
];
export const SEED_DRIVER_PASSWORD = 'driver123';

/** Fixed codes so re-running the seed replaces these bookings instead of duplicating. */
export const DEMO_BOOKING_CODES = {
  weekend: 'FL-DEMO-WKND',
  returnFlow: 'FL-DEMO-RTRN',
  withDriver: 'FL-DEMO-DRVR',
};
