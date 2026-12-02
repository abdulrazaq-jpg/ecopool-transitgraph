# ECOPOOL
## CURRENT PROJECT STATUS REPORT

**Project:** EcoPool – Campus Ride-Pooling Platform  
**Report Date:** 2 December 2026  
**Project Status:** Under Development

---

# 1. PROJECT OVERVIEW

EcoPool is a campus-focused ride-pooling platform designed to connect students and faculty members travelling along similar routes.

The primary objective is to reduce individual transportation costs, make commuting more convenient, and encourage shared transportation within the campus community.

The platform allows users to publish rides, discover available rides, and eventually share travel expenses with other passengers.

The project is being developed using the MERN stack.

### Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 19 |
| Build Tool | Vite |
| Styling | Tailwind CSS 4 |
| Backend | Node.js |
| Backend Framework | Express.js 5 |
| Database | MongoDB Atlas |
| ODM | Mongoose 9 |
| Authentication | JSON Web Tokens (JWT) |
| HTTP Client | Axios |
| Image Storage | Cloudinary |
| Routing API | OpenRouteService / HeiGIT |
| Fuel Price API | API Mitra (approval pending) |

---

# 2. COMPLETED MODULES

## 2.1 USER AUTHENTICATION AND REGISTRATION

**Status: Implemented and tested**

The authentication module allows students and faculty members to register and log in to the platform.

### Implemented functionality

- User registration.
- User login using institutional ID and password.
- Student and Faculty account types.
- Password hashing.
- JWT-based authentication.
- Authentication middleware.
- Protected frontend routes.
- Remember Me functionality.
- Retrieving currently authenticated user information.
- Contact number collection during registration.
- Session management using localStorage and sessionStorage.

### Backend APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/register | Register a new user |
| POST | /api/auth/login | Authenticate a user |
| GET | /api/auth/me | Retrieve logged-in user details |

---

## 2.2 USER PROFILE MANAGEMENT

**Status: Basic implementation completed**

The profile module displays the registered user's information.

### Implemented functionality

- Display full name.
- Display email address.
- Display institutional ID.
- Display account type.
- Display department and academic information.
- Display registered contact number.
- Profile photo preview.

Note: Persistent profile photo upload and profile editing have not been confirmed as completed.

---

## 2.3 DRIVING LICENCE SUBMISSION

**Status: Backend and frontend implementation completed**

The platform requires users to submit their driving licence before publishing rides.

### Implemented functionality

- Driving licence image upload.
- JPG, JPEG and PNG support.
- Maximum file size of 5 MB.
- File-type validation.
- Cloudinary integration.
- Licence submission information stored in MongoDB.
- Replacement of previously uploaded licence images.
- Retrieval of current licence submission status.
- Authentication-protected upload endpoints.

### Backend APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/licenses/upload | Upload or replace driving licence |
| GET | /api/licenses/me | Retrieve current user's licence submission |

**Important:** The current system records licence submissions with the status `SUBMITTED`. Actual licence verification, approval and rejection workflows have not yet been implemented.

---

## 2.4 RIDE PUBLISHING

**Status: Backend and frontend integration completed**

The ride publishing module allows authenticated users to publish their journeys.

### Implemented functionality

- Enter source location.
- Enter destination.
- Select travel date.
- Select departure time.
- Select vehicle category.
- Enter vehicle registration number.
- Select passenger seat capacity.
- Add an optional description.
- Validate ride information.
- Prevent publishing rides with past departure dates.
- Verify driving licence submission.
- Associate the ride with the authenticated publisher.
- Save ride information in MongoDB.
- Redirect the user after successful publication.

### Backend API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/rides | Publish a new ride |

### Current limitations

1. Vehicle-specific passenger capacity restrictions are not implemented.
2. A bike can currently be published with four passenger seats. This needs to be fixed.
3. Fuel cost is currently accepted from the frontend.
4. Automatic fuel-cost calculation is not yet implemented.

---

## 2.5 RIDE MANAGEMENT

**Status: Backend implementation completed and tested**

The ride management module allows users to retrieve and manage their published rides.

### Implemented functionality

- Retrieve all rides published by the logged-in user.
- Retrieve individual ride details.
- Cancel a published ride.
- Verify ride ownership before cancellation.
- Prevent unauthorized users from cancelling another user's ride.
- Prevent repeated cancellation.
- Handle invalid ride IDs.
- Handle non-existent rides.
- Handle unauthenticated requests.

### Backend APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/rides/my-rides | Retrieve user's published rides |
| GET | /api/rides/:id | Retrieve individual ride details |
| PATCH | /api/rides/:id/cancel | Cancel a published ride |

### Cancellation API testing

The following scenarios have been tested successfully:

1. Publisher successfully cancels their own ride.
2. Another user cannot cancel someone else's ride.
3. Already-cancelled rides cannot be cancelled again.
4. Invalid ride IDs are rejected.
5. Non-existent rides return an appropriate error.
6. Unauthenticated cancellation requests are rejected.

The completed-ride cancellation scenario will be tested after implementing ride completion.

---

## 2.6 MY PUBLISHED RIDES

**Status: Frontend and backend integration completed**

The My Published Rides page has been connected to the backend.

Instead of displaying hardcoded sample rides, it now retrieves actual ride records from MongoDB.

### Implemented functionality

- Retrieve published rides from the backend.
- Display actual ride information.
- Display source and destination.
- Display travel date and departure time.
- Display available and total passenger seats.
- Display vehicle category.
- Display vehicle registration number.
- Display estimated fuel cost.
- Display ride status.
- Display summary cards.
- Cancel rides through the backend.
- Update the displayed status after cancellation.
- Loading and error handling.

### Remaining improvements

- Cancelled rides should disappear from the active published-rides list.
- Cancelled records should remain stored in MongoDB.
- Passenger request information will be integrated after implementing the booking system.

The Edit Ride functionality has intentionally been excluded. Published rides will not be editable.

---

# 3. FUEL COST CALCULATION SYSTEM

**Status: Research and API integration underway**

One of the important features planned for EcoPool is automatic fuel-cost estimation.

The platform will calculate fuel expenses instead of allowing hosts to enter arbitrary amounts.

### Agreed design decisions

1. Support Petrol and Diesel.
2. Use predefined average mileage values according to vehicle category and fuel type.
3. Calculate actual road distance using a routing API.
4. Retrieve current fuel prices using a fuel-price API.
5. Calculate the total estimated fuel expenditure on the backend.
6. Divide the estimated expenditure equally among the host and booked passengers.
7. Recalculate the per-person contribution whenever passengers book or cancel seats.
8. Keep the original total fuel estimate fixed after ride publication.

### Planned calculation

Fuel required:

Distance (km) / Standard mileage (km/litre)

Total fuel cost:

Fuel required (litres) × Fuel price per litre

Per-person contribution:

Total fuel cost / (1 + Number of booked passengers)

The host is included as one occupant but is not included in the passenger seat count.

### API integration progress

**OpenRouteService / HeiGIT**

- Account created.
- API key obtained.
- API key configured in backend environment variables.
- Successful routing API request tested using coordinates.
- Distance and travel duration successfully retrieved.

**API Mitra**

- Account created.
- API key generated and saved.
- Fuel Price service access requested.
- API requests tested.
- Service returned `service_not_activated`.
- Service approval was pending in the last confirmed update.

The complete fuel-cost calculation will be implemented after verifying access to the fuel-price service.

---

# 4. MODULES NOT YET IMPLEMENTED

The following modules are important for completing the EcoPool platform.

## 4.1 FIND RIDES

**Status: Pending backend integration**

The Find Rides module needs to allow users to discover rides published by other users.

### Planned functionality

- Retrieve available rides from MongoDB.
- Search by source location.
- Search by destination.
- Filter by travel date.
- Display available passenger seats.
- Display vehicle information.
- Display host information.
- View individual ride details.
- Exclude cancelled and unavailable rides from booking options.

## 4.2 BOOKING MANAGEMENT

**Status: Not implemented**

This is one of the major remaining modules.

### Planned functionality

- Passenger requests to join a ride.
- Host receives booking requests.
- Host approves or rejects requests.
- Passenger receives booking confirmation.
- Available seats update automatically.
- Prevent overbooking.
- Passenger cancellation.
- Restore seats after cancellation.
- Display booking history.
- Manage passenger requests.

Booking operations must use appropriate database safeguards to prevent multiple simultaneous requests from exceeding available seats.

## 4.3 RIDE COMPLETION

**Status: Not implemented**

### Planned functionality

- Mark rides as completed.
- Prevent invalid completion operations.
- Update ride status.
- Maintain completed ride records.
- Display ride history.

## 4.4 NOTIFICATIONS

**Status: Not implemented**

### Planned functionality

- Booking request notifications.
- Booking approval notifications.
- Booking rejection notifications.
- Ride cancellation notifications.
- Ride-related status updates.

## 4.5 ADMINISTRATIVE MODULE

**Status: Not implemented**

### Planned functionality

- Administrative dashboard.
- Driving licence verification.
- Approve or reject submitted licences.
- Manage users.
- Monitor published rides.
- Handle reported or problematic accounts.

## 4.6 PAYMENT SYSTEM

**Status: Not implemented**

The current project design focuses on calculating and displaying estimated fuel contributions.

No payment gateway or actual money-transfer functionality has been implemented or finalized.

---

# 5. CURRENT PROJECT STATUS SUMMARY

| Module | Current Status |
|---|---|
| User Registration | Completed |
| User Login | Completed |
| JWT Authentication | Completed |
| User Profile | Basic implementation completed |
| Contact Number Management | Completed |
| Driving Licence Upload | Completed |
| Driving Licence Verification | Pending |
| Ride Publishing | Completed |
| Vehicle-Specific Seat Validation | Pending |
| Get My Published Rides API | Completed |
| Get Individual Ride API | Completed |
| Cancel Ride API | Completed |
| My Published Rides Frontend | Integrated |
| Find Rides | Pending |
| Booking Management | Pending |
| Automatic Fuel Calculation | Pending |
| Ride Completion | Pending |
| Ride History | Pending |
| Notifications | Pending |
| Admin Dashboard | Pending |
| Payment Integration | Not planned/finalized |

---

# 6. CURRENT ISSUES REQUIRING ATTENTION

The following issues should be addressed before proceeding with major new modules.

### Issue 1: Vehicle-Specific Seat Restrictions

Currently, the application allows users to select four passenger seats even when the selected vehicle is a bike.

Required correction:

- Bike: Maximum 1 passenger.
- Car: Maximum 7 passengers.
- Other: Capacity must be defined according to the supported vehicle category.

The restriction must be enforced in both frontend and backend validation, as well as the database model.

### Issue 2: Cancelled Ride Visibility

Currently, cancelled rides continue to appear on the My Published Rides page.

Required correction:

- Remove successfully cancelled rides from the displayed active list.
- Retain cancelled ride records in MongoDB.
- Ensure refreshing the page does not display those cancelled rides again.

### Issue 3: Automatic Fuel Cost Calculation

The current implementation allows the host to submit the fuel-cost estimate.

Required correction:

- Remove host-controlled fuel-cost input.
- Calculate fuel cost on the backend.
- Store the calculation details with the published ride.
- Calculate per-person contributions based on confirmed passengers.

---

# 7. RECOMMENDED DEVELOPMENT ROADMAP

The following sequence is recommended for the remaining development work.

| Priority | Task |
|---|---|
| 1 | Fix vehicle-specific passenger seat restrictions |
| 2 | Finalize My Published Rides behaviour |
| 3 | Integrate Find Rides with the backend |
| 4 | Implement ride search and filtering |
| 5 | Design and implement the booking system |
| 6 | Implement host approval and rejection of booking requests |
| 7 | Implement automatic fuel-cost calculation |
| 8 | Implement dynamic per-person fuel contributions |
| 9 | Implement ride completion |
| 10 | Implement ride history |
| 11 | Implement notifications |
| 12 | Develop administrative functionality |
| 13 | Perform complete integration and security testing |
| 14 | Prepare the application for deployment |

---

# 8. OVERALL PROJECT ASSESSMENT

EcoPool has successfully established its core backend foundation.

The following major capabilities are already implemented:

- User authentication and authorization.
- User registration and profile information.
- Driving licence submission.
- Ride publishing.
- Ride retrieval.
- Ride cancellation.
- Frontend integration for published rides.

The project has progressed beyond the initial setup stage and now has functional host-side ride-management capabilities.

However, the passenger journey is not complete because ride discovery and booking functionality are still pending.

The automatic fuel-cost calculation system also requires further API integration.

Therefore, EcoPool should currently be considered an actively developing ride-pooling application with its authentication, licence-submission and host-side ride-management foundations implemented.

The next major development objective is to complete vehicle-specific validation and then build the complete passenger journey, from discovering a ride to booking a seat and sharing the estimated travel expenses.

---

**END OF PROJECT STATUS REPORT**
