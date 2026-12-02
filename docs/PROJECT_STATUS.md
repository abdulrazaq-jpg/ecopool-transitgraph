# EcoPool Project Status

## 1. Project Overview
EcoPool is a campus-focused ride-pooling MERN platform for students and faculty members to publish rides, discover available rides, manage bookings, verify driving licences, and share estimated fuel expenses.

## 2. Technology Stack
- **Frontend**: React 19, Vite 8, Tailwind CSS 4, Axios, React Router 7
- **Backend**: Node.js, Express 5, Mongoose 9, MongoDB Atlas, JWT, express-validator
- **External Services**: Cloudinary (licence image storage); OpenRouteService / HeiGIT & API Mitra (planned)

## 3. Completed Modules
- User registration & login using institutional ID and password
- JWT authentication and protected routes
- Driving licence upload with Cloudinary integration
- Ride publishing (`POST /api/rides`) with vehicle-specific passenger capacity (`Bike`: 1 seat; `Car`/`Other`: 1–7 seats)

## 4. Partially Completed Modules
- **My Published Rides**: Backend endpoints (`getMyPublishedRides`, `getRideById`, `cancelRide`) and frontend (`MyPublishedRides.jsx`) have uncommitted changes in the working tree; cancelled rides still appear in the active list.
- **User Profile**: Basic user model and frontend page exist; full profile management/sync is incomplete.
- **Student & Faculty Dashboards**: Connected to `AuthContext`, not yet synchronized with live ride/booking backend data.
- **Find Rides**: Frontend UI exists, not fully integrated with backend search/discovery APIs.

## 5. Pending Modules
- Booking management (ride requests, approve/reject)
- Automatic fuel-cost calculation
- Ride completion functionality
- Notifications
- Administrative driving licence verification

## 6. Known Bugs
- Cancelled rides remain visible in the active list on `MyPublishedRides.jsx`.
- Uncommitted pre-existing changes exist in `rideController.js`, `rideRoutes.js`, and `MyPublishedRides.jsx`.
- Student Dashboard is not synchronized with backend ride/booking data.

## 7. Current Development Phase
**Phase 1: Improvement, Stabilization and Testing**

## 8. Last Successfully Completed Task
Enforced vehicle-specific passenger capacity for Ride Publishing (`Bike` restricted to 1 passenger seat; `Car`/`Other` 1–7 passenger seats) across `Ride.js`, `rideValidator.js`, and `CreateRide.jsx`.

## 9. Last Git Commit
- `2dbd399` — `fix: enforce vehicle-specific passenger capacity` (plus subsequent docs commit)

## 10. Next Recommended Task
Review, stabilize, and verify **My Published Rides** (including ensuring cancelled rides remain in MongoDB but are excluded from the displayed active published-rides list).
