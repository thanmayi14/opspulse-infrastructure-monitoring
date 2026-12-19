# OpsPulse – Infrastructure Monitoring & Incident Management Platform

OpsPulse is a MERN-stack infrastructure monitoring and incident management application designed to help teams monitor services, detect outages, manage incidents, track service dependencies, and maintain operational runbooks through a centralized dashboard.

## Live Demo

- **Frontend:** https://opspulse-infrastructure-monitoring.vercel.app
- **Backend API:** https://opspulse-api-2bmb.onrender.com
- **GitHub Repository:** https://github.com/thanmayi14/opspulse-infrastructure-monitoring

> The backend may take a short time to respond after inactivity because of hosting cold starts.

## Features

### Authentication and Access Control
- User authentication using JWT.
- Password hashing with bcrypt.
- Role-based access control.
- Admin user management and role updates.
- Protected application routes.

### Service Monitoring
- Register and manage monitored services.
- Heartbeat-based service health tracking.
- Detect services that stop sending heartbeats.
- Automatically identify service outages.
- Generate incidents when monitored services become unavailable.

### Incident Management
- View and manage incidents.
- Track incident status and lifecycle.
- Associate incidents with monitored services.
- Maintain incident history and audit information.

### Service Dependencies
- Track relationships between services.
- Manage service dependency information.
- Restrict dependency modifications to authorized roles.

### Runbook Management
- Create and manage operational runbooks.
- Associate runbooks with services and incidents.
- Provide operational information for incident response.

### Dashboard
- Centralized overview of infrastructure operations.
- Navigation across services, incidents, dependencies, and runbooks.

## Application Screenshots

### Login
![OpsPulse Login](screenshots/login.png)

### Dashboard
![OpsPulse Dashboard](screenshots/dashboard.png)

### Service Management
![OpsPulse Services](screenshots/services.png)

### Service Dependencies
![OpsPulse Dependencies](screenshots/dependencies.png)

### Incident Management
![OpsPulse Incidents](screenshots/incidents.png)

### Incident Details
![OpsPulse Incident Details](screenshots/05-incident-details.png)

### Runbook Management
![OpsPulse Runbooks](screenshots/06-runbooks.png)

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcrypt |
| API Communication | Axios, REST APIs |
| Real-time Backend | Socket.IO |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Version Control | Git, GitHub |

## Architecture

OpsPulse follows a client-server architecture.

```text
                 User
                  |
                  v
          React Frontend
             (Vite)
                  |
                  v
           Axios API Client
                  |
                  v
          Express REST API
                  |
        +---------+---------+
        |         |         |
        v         v         v
   Authentication Services Incidents
        |         |         |
        +---------+---------+
                  |
                  v
             MongoDB
             (Mongoose)

        Background Monitoring
                  |
                  v
          Heartbeat Checks
                  |
                  v
        Automatic Incident Creation

        Socket.IO Backend
        for Incident Events
```

The frontend communicates with the backend through REST APIs. The backend uses Mongoose to interact with MongoDB. A scheduled monitoring process checks service heartbeats and detects unavailable services.

## Project Structure

```text
OpsPulse/
|
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── layouts/
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Services.jsx
│   │   │   ├── Incidents.jsx
│   │   │   ├── Dependencies.jsx
│   │   │   └── Runbooks.jsx
│   │   └── services/
│   │       └── api.js
│   ├── vercel.json
│   └── package.json
|
├── server/
│   ├── User.js
│   ├── Service.js
│   ├── Incident.js
│   ├── Runbook.js
│   ├── authController.js
│   ├── authService.js
│   ├── authMiddleware.js
│   ├── authRoutes.js
│   ├── serviceController.js
│   ├── serviceRoutes.js
│   ├── heartbeatService.js
│   ├── heartbeatRoutes.js
│   ├── monitorServices.js
│   ├── incidentController.js
│   ├── incidentService.js
│   ├── incidentRoutes.js
│   ├── runbookController.js
│   ├── runbookRoutes.js
│   ├── socket.js
│   ├── app.js
│   ├── server.js
│   ├── env.js
│   ├── auth.test.js
│   ├── service.test.js
│   ├── socket.test.js
│   ├── mongo.integration.test.js
│   └── package.json
|
└── README.md
```

## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB local installation or MongoDB Atlas account
- Git
- VS Code or another code editor

### 1. Clone the Repository

```bash
git clone https://github.com/thanmayi14/opspulse-infrastructure-monitoring.git
cd opspulse-infrastructure-monitoring
```

### 2. Configure the Backend

```bash
cd server
npm install
```

Create a `.env` file using the provided `.env.example` as a reference.

Configure the required environment variables, including:

- `MONGODB_URI` – MongoDB connection string.
- `JWT_SECRET` – Strong, randomly generated JWT signing secret.
- `PORT` – Backend server port.
- Admin bootstrap credentials, if using the bootstrap functionality.
- `CLIENT_ORIGIN` – Allowed frontend origin.

Refer to `server/.env.example` for the exact variable names and expected configuration.

### 3. Start the Backend

```bash
npm run dev
```

The backend uses the configured port, connects to MongoDB, initializes required indexes, and bootstraps the Admin account when configured.

### 4. Configure the Frontend

Open a separate terminal:

```bash
cd client
npm install
```

Create a `.env` file and configure:

```env
VITE_API_URL=http://localhost:3000/api
```

Use the appropriate backend URL and port for your local configuration.

### 5. Start the Frontend

```bash
npm run dev
```

Open the local URL displayed by Vite in your browser.

## Testing

The backend uses Node.js's built-in test runner.

Run backend tests:

```bash
cd server
npm test
```

The repository contains the following backend test files:

| Test file | Main coverage |
|---|---|
| `auth.test.js` | Authentication, JWT validation, roles and Admin operations |
| `service.test.js` | Heartbeats, monitoring and scheduled health checks |
| `socket.test.js` | Socket authentication, rooms and incident event broadcasting |
| `mongo.integration.test.js` | MongoDB-backed authentication, services, incidents, runbooks and lifecycle operations |

**Important:** The MongoDB integration test requires a dedicated test database. Configure `MONGODB_TEST_URI` to point to a disposable database whose name meets the test's safety check. The integration test clears application collections. Never point it at a production database.

The frontend currently has build and lint scripts but no dedicated frontend test suite.

## Deployment

### Frontend – Vercel

The React frontend is deployed on Vercel.

- Root directory: `client`
- Configure `VITE_API_URL` as a build-time environment variable.
- The repository includes `client/vercel.json` to support client-side routing.

### Backend – Render

The Express backend is deployed on Render.

- Root directory: `server`
- Start command: `npm start`
- Configure the required MongoDB, JWT, port, Admin bootstrap, and frontend-origin environment variables in the Render dashboard.

The backend health endpoint is:

```text
GET /api/health
```

> Deployment configuration and environment variables should be checked in the hosting dashboards. Do not commit real credentials or `.env` files.

## AI-Assisted Development Experience – Code0

Code0 was used as a development assistance and repository analysis tool during the project. Its findings were reviewed against the actual repository rather than accepted without verification.

### Activity 1 – Repository Architecture Analysis

**Objective:** Understand the existing application structure and its main components.

**Code0 contribution:**
- Inspected the React frontend and Express backend.
- Identified application pages, authentication modules, database models, monitoring logic, incident handling, and runbook functionality.
- Reviewed the separation between frontend API communication and backend services.

**Independent verification:**
- Confirmed the repository path and active branch.
- Checked the identified source files and application structure.
- Reviewed the frontend routing and backend API mounting.

**Outcome:** Established a clear understanding of the application's architecture and identified areas where the repository still contains unused scaffolding.

### Activity 2 – Security and Error-Handling Review

**Objective:** Identify possible security and validation weaknesses.

**Code0 contribution:**
- Reviewed authentication routes and controller logic.
- Examined password validation, email validation, JWT configuration, and CORS settings.
- Reported potential improvements to authentication protection and input validation.

**Independent verification:**
- Checked the reported findings against the corresponding authentication, environment, and application configuration files.
- Distinguished confirmed configuration or validation gaps from risks that could not be confirmed without inspecting runtime secrets.

**Outcome:** Identified improvements involving authentication rate limiting, password byte-length handling, email validation, JWT secret provisioning, and explicit CORS configuration.

### Activity 3 – Automated Test Coverage Review

**Objective:** Understand existing backend test coverage and identify missing test scenarios.

**Code0 contribution:**
- Inspected the backend test files and package scripts.
- Mapped authentication, service monitoring, Socket.IO, and MongoDB integration test coverage.
- Identified additional edge cases that could benefit from regression tests.

**Independent verification:**
- Checked the test file names, declared test cases, package scripts, and integration-test database safety checks.
- Reviewed the distinction between mocked tests and MongoDB-backed integration tests.

**Outcome:** Identified 20 declared backend test cases and the absence of a dedicated frontend test suite. This was a coverage review; tests were not executed as part of this activity.

### Activity 4 – Service Dependency Deletion Analysis

**Objective:** Investigate whether deleting a service can leave invalid dependency references.

**Code0 contribution:**
- Traced dependency storage in `server/Service.js`.
- Reviewed the `remove()` function in `server/serviceController.js`.
- Examined inbound dependency cleanup and existing integration-test coverage.
- Identified possible failure and concurrency scenarios.

**Independent verification:**
- Checked the dependency model, deletion logic, and integration-test assertions.
- Confirmed that the existing test checks deletion of a service that owns a dependency, rather than directly checking deletion of a referenced target service.

**Outcome:** Inbound references are normally cleaned up after deletion. However, cleanup failure or concurrent dependency updates may leave dangling references. Recommended coordinated deletion and dependency updates, atomic cleanup where supported, and a regression test for deleting a referenced target.

### Activity 5 – Deployment and Production-Readiness Review

**Objective:** Review deployment configuration and production-readiness risks.

**Code0 contribution:**
- Inspected frontend and backend configuration.
- Reviewed environment-variable validation, Express CORS, Socket.IO origin settings, API URL configuration, health checks, and error handling.
- Identified deployment and scaling recommendations.

**Independent verification:**
- Checked the referenced configuration files and deployment-related source paths.
- Distinguished confirmed configuration gaps from conditional risks that require runtime verification.

**Outcome:** Identified that Express CORS does not currently use `CLIENT_ORIGIN`, the frontend API client falls back to a localhost URL when `VITE_API_URL` is missing, and the health endpoint does not verify database readiness. Also identified recommendations for production secret provisioning, structured logging, and multi-instance monitoring coordination.

### Reflection

Code0 helped accelerate repository exploration, architecture understanding, test-coverage mapping, and identification of potential edge cases. Independent verification was important for checking the actual source code, understanding the limitations of existing tests, and distinguishing confirmed issues from recommendations.

The five activities were primarily analysis and review tasks. They did not automatically imply that the reported improvements were implemented or that tests passed.

## Future Improvements

- Configure an explicit production CORS allowlist for Express and Socket.IO.
- Add production validation for the frontend API URL.
- Implement a database readiness endpoint.
- Add regression tests for dependency deletion and concurrent updates.
- Expand frontend automated testing.
- Improve structured logging and production monitoring.
- Coordinate scheduled monitoring and real-time event broadcasting before scaling to multiple backend instances.

## Author

**OpsPulse – Infrastructure Monitoring & Incident Management Platform**

Developed as part of the Frigga Cloud Labs MERN technical assessment.

GitHub: https://github.com/thanmayi14/opspulse-infrastructure-monitoring
