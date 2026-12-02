# EcoPool Development Log

---

### Development Entry #001

Date: 2026-12-02

Module: Ride Publishing

Problem: Selecting `Bike` as the vehicle type still allowed publishing rides with up to 7 passenger seats (and defaulted to 4 seats on the frontend), without vehicle-specific capacity validation in the frontend, backend validator, or Mongoose schema.

Root Cause: `CreateRide.jsx` rendered a static `[1..7]` seat list with a default of `"4"` and did not constrain `totalSeats` when `vehicle` changed to `"Bike"`. `rideValidator.js` and `Ride.js` only validated `totalSeats` as an integer between `1` and `7` without checking `vehicle`.

Files Modified:
- `ecopool-backend/src/models/Ride.js`
- `ecopool-backend/src/validators/rideValidator.js`
- `ecopool-frontend/src/pages/CreateRide.jsx`

Changes Implemented:
- Added a custom Mongoose validator on `totalSeats` in `Ride.js` enforcing `totalSeats === 1` when `vehicle === "Bike"`.
- Added cross-field `.custom()` validation in `rideValidator.js` rejecting `Bike` rides with `totalSeats > 1`.
- Updated `CreateRide.jsx` to automatically set `totalSeats` to `"1"` when `vehicle` is changed to `"Bike"`, restrict seat options to `[1]` for `Bike` (and `[1..7]` for `Car`/`Other`), and validate `Bike` seat count before submission.

Backend Testing:
- Automated validator & Mongoose schema script (`verify_ride_capacity.mjs`): 10/10 assertions passed (rejected `Bike` with 4 and 2 seats, accepted `Bike` with 1 seat, accepted `Car` with 4 seats, rejected `Car` with 8 seats, accepted `Other` with 7 seats).
- Automated HTTP API integration script (`verify_ride_api.mjs`) against Express `app` and MongoDB Atlas: unauthenticated `POST /api/rides` returned `401`; `Bike` + 4 seats returned `400`; `Car` + 8 seats returned `400`; `Bike` + 1 seat returned `201`.

Frontend Testing:
- Automated build (`npm run build`): succeeded (`vite build`, 105 modules transformed in 362ms).
- Automated lint (`npm run lint`): `CreateRide.jsx` introduced no new lint errors (1 pre-existing unused `React` import warning/error remains untouched).
- Interactive browser UI testing: pending manual verification.

Database Verification:
- Verified in MongoDB Atlas that the `Bike` ride created during API integration testing persisted with `vehicle: "Bike"`, `totalSeats: 1`, and `availableSeats: 1`, then deleted the temporary test document (`6b0fa17d257a9bec786dc053`).

Test Results: All automated backend validator, Mongoose schema, API integration, and frontend production build checks passed. Interactive browser UI verification is pending manual check.

Git Commit: `fix: enforce vehicle-specific passenger capacity`

Commit Hash: `2dbd399`

GitHub Push: Pushed to `origin/main` (alongside documentation commit).

Final Status: Completed (automated checks passed; interactive UI check pending manual verification).
